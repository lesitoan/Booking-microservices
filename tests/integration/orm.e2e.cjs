const assert = require('node:assert/strict');
const { test } = require('node:test');
const { execFileSync } = require('node:child_process');

function execute(service, source) {
  assert.equal(process.env.APP_PROFILE, 'test', 'ORM integration requires isolated test infrastructure');
  const script = "const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');" + source;
  try {
    execFileSync('docker', ['compose', '--env-file', 'config/test/.env', 'exec', '-T', '--index', '1', service, 'node', '-e', script], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    assert.fail(error.stderr?.toString() || 'ORM transaction verification failed');
  }
}

for (const service of ['inventory', 'booking']) {
  test(service + ' rolls back TypeORM repository writes with SQL on the same connection', () => {
    execute(service, `
      const {DataSource}=require('typeorm');
      const {TypeOrmDatabase,typeOrmOptions,ormManager}=require('./dist/packages/technical/typeorm-database');
      const entities=require('./dist/apps/${service}/src/data/entities');
      (async()=>{
        const source=new DataSource({...typeOrmOptions('${service}'),entities:entities['${service}Entities']});
        await source.initialize();
        try {
          const db=new TypeOrmDatabase(source),id=randomUUID(),stop=new Error('rollback');
          await assert.rejects(db.transaction(async tx=>{
            await ormManager(tx).getRepository(entities.OutboxEntity).insert({id,envelope:{transactionTest:true}});
            assert.equal((await tx.query('SELECT id FROM outbox WHERE id=$1',[id])).rowCount,1);
            throw stop;
          }),e=>e===stop);
          assert.equal(await source.getRepository(entities.OutboxEntity).countBy({id}),0);
          assert.equal((await db.query('SELECT id FROM outbox WHERE id=$1',[id])).rowCount,0);
        } finally {await source.destroy();}
      })().catch(error=>{console.error(error.name,error.code || '',error.message);process.exitCode=1;});
    `);
  });
}

for (const service of ['identity', 'payment']) {
  test(service + ' rolls back native Prisma writes with SQL on the same connection', () => {
    const name=service[0].toUpperCase()+service.slice(1)+'Database';
    const operation=service==='identity'
      ? "await tx.user.create({data:{id,email:id+'@example.test',displayName:'ORM rollback',passwordHash:'test-only',role:'CUSTOMER'}});assert.equal((await tx.$queryRawUnsafe('SELECT id FROM users WHERE id=$1::uuid',id)).length,1);"
      : "await tx.outbox.create({data:{id,envelope:{transactionTest:true}}});assert.equal((await tx.$queryRawUnsafe('SELECT id FROM outbox WHERE id=$1::uuid',id)).length,1);";
    const count=service==='identity'?'database.client.user.count({where:{id}})':'database.client.outbox.count({where:{id}})';
    execute(service, `
      const {${name}}=require('./dist/apps/${service}/src/data/${service}-database');
      (async()=>{
        const database=new ${name}();
        try {
          await database.onModuleInit();
          const id=randomUUID(),stop=new Error('rollback');
          await assert.rejects(database.client.$transaction(async tx=>{${operation}throw stop;}),e=>e===stop);
          assert.equal(await ${count},0);
          ${service==='payment'?`
            const {paymentSession}=require('./dist/apps/payment/src/data/payment-session');
            await assert.rejects(database.transaction(async tx=>{
              await paymentSession(tx).outbox.create({data:{id,envelope:{transactionTest:true}}});
              assert.equal((await tx.query('SELECT id FROM outbox WHERE id=$1',[id])).rowCount,1);
              throw stop;
            }),e=>e===stop);
            assert.equal(await database.client.outbox.count({where:{id}}),0);
          `:''}
        } finally {await database.onApplicationShutdown();}
      })().catch(error=>{console.error(error.name,error.code || '',error.message);process.exitCode=1;});
    `);
  });
}
