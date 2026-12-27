export const showFocused = () => requestAnimationFrame(() => {
    const item = document.activeElement;
    if (item?.closest('.popover')) item.scrollIntoView({ block: 'nearest' });
});
