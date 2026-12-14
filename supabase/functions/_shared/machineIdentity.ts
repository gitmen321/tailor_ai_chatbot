export function machinePart(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

export function machineKey(brand: string, model: string): string {
  const normalizedBrand = machinePart(brand);
  const normalizedModel = machinePart(model);
  if (!normalizedBrand || !normalizedModel) throw new Error("Machine brand and model are required");
  return `${normalizedBrand}|${normalizedModel}`;
}
