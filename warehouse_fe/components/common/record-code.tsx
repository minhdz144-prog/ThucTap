/** Keep both identifying ends of long document codes visible on narrow screens. */
export function RecordCode({ value }: { value: string }) {
  const display = value.length > 28 ? `${value.slice(0, 12)}…${value.slice(-8)}` : value;
  return (
    <span title={value} className="font-mono text-sm [overflow-wrap:anywhere]">
      <span aria-hidden="true">{display}</span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
