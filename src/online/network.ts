/**
 * La conexión a Internet de la que sale una dirección, para contar juntos los dispositivos de una
 * casa. Con IPv4 comparten dirección. Con IPv6 cada uno tiene la suya y la puede cambiar: lo común
 * son los cuatro primeros grupos.
 */
export function networkOf(address: string): string {
  if (address.includes(".") || !address.includes(":")) return address;
  const [start = [], end = []] = address.split("::").map((side) => side.split(":").filter(Boolean));
  const zeros = Array(Math.max(0, 8 - start.length - end.length)).fill("0");
  return [...start, ...zeros, ...end].slice(0, 4).join(":");
}
