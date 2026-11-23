export function lines(text: FormDataEntryValue | null) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function validImages(values: string[]) {
  return (
    values.length <= 5 &&
    values.every((value) => {
      if (value.length > 2048) return false;
      try {
        return new URL(value).protocol === "https:";
      } catch {
        return false;
      }
    })
  );
}
