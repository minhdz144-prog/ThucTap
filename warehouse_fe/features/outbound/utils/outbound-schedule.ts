// Native local datetime values have a sortable YYYY-MM-DDTHH:mm format.
export function outboundScheduleBounds(delivery: string, due = '') {
  const valid = (value: string) =>
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) && Number.isFinite(new Date(value).getTime());
  return {
    deliveryMinimum: valid(due) ? due : undefined,
    pickingMaximum: valid(delivery) ? delivery : undefined,
    pickingDisabled: !valid(delivery),
  };
}
