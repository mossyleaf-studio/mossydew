export function menuKeydown(event: KeyboardEvent) {
    if (event.key === 'Tab') {
        event.preventDefault();
        event.target?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        return;
    }
    requestAnimationFrame(() => {
        const item = document.activeElement;
        if (item?.closest('.popover')) item.scrollIntoView({ block: 'nearest' });
    });
}
