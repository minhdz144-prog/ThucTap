export function truncateMovementCode(value: string, head = 7, tail = 5) {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}
