import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export function color(value, fallback) {
    return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

export function appearance(settings) {
    const theme = settings.get_uint('theme');
    const light = theme === 1;
    const background = theme === 2 ? color(settings.get_string('background'), '#0c0c10')
        : light ? '#f5f5fa' : '#0c0c10';
    const foreground = theme === 2 ? color(settings.get_string('foreground'), '#faf9fc')
        : light ? '#19191f' : '#faf9fc';
    const accent = color(settings.get_string('accent'), '#ff9971');
    const rgb = background.slice(1).match(/../g).map(hex => parseInt(hex, 16));
    const u = key => settings.get_uint(key);
    const css = [
        `background-color: rgba(${rgb.join(',')},${u('opacity') / 100})`,
        `color: ${foreground}`,
        `border-radius: ${u('radius')}px`,
        `border: ${settings.get_boolean('border') ? 1 : 0}px solid rgba(${light ? '0,0,0' : '255,255,255'},0.20)`,
        `min-width: ${u('min-width')}px`,
        `padding: ${u('height-padding')}px ${u('padding')}px`,
        `font-weight: ${settings.get_boolean('bold') ? 'bold' : 'normal'}`,
    ];
    if (u('font-size'))
        css.push(`font-size: ${Math.max(9, u('font-size'))}px`);
    return {css: css.join('; ') + ';', accent, light};
}

export function clockText(settings, systemClock, use24h, now = GLib.DateTime.new_now_local()) {
    const format = settings.get_uint('clock-format');
    const date = settings.get_uint('clock-date');
    const seconds = settings.get_boolean('clock-seconds');
    let time = systemClock;
    if (format || seconds) {
        const twelve = format === 1 || (!format && !use24h);
        const pattern = (twelve ? '%l:%M' : '%H:%M') + (seconds ? ':%S' : '') + (twelve ? ' %p' : '');
        time = now.format(pattern).trim();
    }
    const prefix = ['', '%a', '%b %e', '%a, %b %e'][date];
    return prefix ? now.format(prefix) + '  ·  ' + time : time;
}

export function startShelf(path) {
    // A single GTK application on the session bus can receive native file drops.
    const proc = Gio.Subprocess.new(['gjs', '-m', GLib.build_filenamev([path, 'shelf.js'])],
        Gio.SubprocessFlags.NONE);
    proc.wait_async(null, (child, result) => child.wait_finish(result));
}

export function transformText(action, text) {
    switch (action) {
    case 'trim': return text.trim();
    case 'line': return text.trim().replace(/\s+/gu, ' ');
    case 'upper': return text.toLocaleUpperCase();
    case 'lower': return text.toLocaleLowerCase();
    default: return text;
    }
}
