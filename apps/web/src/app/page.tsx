import { Suspense } from "react";
import { CatalogScreen } from "@/screens/catalog/catalog-screen";
import { Loading } from "@/components/feedback/query-state";
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <CatalogScreen />
    </Suspense>
  );
}
