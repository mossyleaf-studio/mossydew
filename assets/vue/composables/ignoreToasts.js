export function ignoreToasts(event) {
    if (event.target.closest('.toast')) event.preventDefault();
}
