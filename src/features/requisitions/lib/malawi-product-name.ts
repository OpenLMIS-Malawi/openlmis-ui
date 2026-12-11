type RequisitionProductName = { fullProductName?: string | null; netContent?: number | null };

export function requisitionProductName(product: RequisitionProductName | undefined) {
  const name = product?.fullProductName;
  const count = product?.netContent;
  if (!name || count == null) return name;
  const suffix = ` (${count})`;
  return name.includes(suffix) ? name : `${name}${suffix}`;
}
