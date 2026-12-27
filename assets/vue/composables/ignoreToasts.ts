export function ignoreToasts(event: Event) {
    if ((event.target as Element).closest('.toast')) event.preventDefault();
}
