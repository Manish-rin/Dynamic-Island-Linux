import Cairo from 'cairo';

const TAU = 2 * Math.PI;
const wave = t => 0.5 - 0.5 * Math.cos(TAU * t);

function ink(cr, color, opacity = 1) {
    cr.setSourceRGBA(...color, opacity);
}

function dot(cr, x, y, r) {
    cr.arc(x, y, r, 0, TAU);
    cr.fill();
}

function stroke(cr, width, x, y, ...points) {
    cr.setLineWidth(width);
    cr.moveTo(x, y);
    for (let i = 0; i < points.length; i += 2)
        cr.lineTo(points[i], points[i + 1]);
    cr.stroke();
}

// Coordinates are in a 24 by 16 design space. Only the icon surface repaints.
function orbit(cr, t, {accent, shine}) {
    const p = Math.min(1, t / 2.6);
    const angle = -0.32 + TAU * (p - Math.sin(TAU * p) / TAU);
    cr.translate(12, 8);
    cr.rotate(-0.42);
    cr.save();
    cr.scale(1, 0.43);
    ink(cr, accent, 0.56);
    cr.setLineWidth(1.7);
    cr.arc(0, 0, 9, 0, TAU);
    cr.stroke();
    cr.restore();
    ink(cr, accent);
    dot(cr, 0, 0, 4.4);
    ink(cr, shine, 0.65);
    dot(cr, -1, -1.8, 1.5);
    for (let i = 6; i >= 0; i--) {
        const a = angle - 0.14 * i;
        ink(cr, shine, 1 - i / 7);
        dot(cr, 9 * Math.cos(a), 3.87 * Math.sin(a), i ? 1 - i / 10 : 1.9);
    }
}

function charge(cr, t, {green}) {
    const phase = (t / 1.65) % 1;
    const pulse = wave(phase);
    ink(cr, green, 0.08 + pulse * 0.14);
    dot(cr, 12, 8, 5 + pulse * 3);
    for (const side of [-1, 1]) {
        for (const offset of [0, 0.5]) {
            const p = (phase + offset) % 1;
            const x = 12 + side * (11 - 5 * p);
            ink(cr, green, 0.15 + 0.85 * wave(p));
            stroke(cr, 1.6, x, 8, x + side * 0.4, 8);
        }
    }
    ink(cr, green, 0.76 + 0.24 * pulse);
    cr.moveTo(13.7, 0.7);
    cr.lineTo(6.8, 9);
    cr.lineTo(11.1, 9);
    cr.lineTo(10.2, 15.3);
    cr.lineTo(17.2, 6.6);
    cr.lineTo(12.9, 6.6);
    cr.closePath();
    cr.fill();
    // Run a narrow highlight through the bolt on each pulse.
    cr.save();
    cr.moveTo(8, 7.8);
    cr.lineTo(12.8, 2);
    cr.lineTo(11.9, 7.8);
    cr.closePath();
    cr.clip();
    ink(cr, [1, 1, 1], 0.8 * pulse);
    const y = 11 - 10 * phase;
    stroke(cr, 2.5, 7, y + 1, 15, y - 2);
    cr.restore();
}

function equalizer(cr, t, {accent, shine}) {
    // A decorative rhythm, independent of the microphone and audio output.
    for (let i = 0; i < 6; i++) {
        const beat = wave(t * 1.65 - i * 0.18);
        const syncopation = wave(t * (0.83 + i * 0.09) + i * 0.32);
        const energy = 0.58 * beat + 0.42 * syncopation;
        const half = 0.45 + energy * (i === 0 || i === 5 ? 4.3 : 6.2);
        const x = 2.5 + 3.8 * i;
        ink(cr, accent, 0.68 + 0.32 * energy);
        stroke(cr, 2.55, x, 8 - half, x, 8 + half);
        ink(cr, shine, energy * 0.85);
        dot(cr, x, 8 - half, 1.25);
    }
}

function download(cr, t, {blue}) {
    const phase = (t / 1.32) % 1;
    const offset = 3 * wave(phase);
    ink(cr, blue, 0.7 + 0.3 * wave(phase));
    stroke(cr, 1.75, 4, 11.5, 4, 14.5, 20, 14.5, 20, 11.5);
    ink(cr, blue);
    stroke(cr, 2.2, 12, 1.3 + offset, 12, 8 + offset);
    stroke(cr, 2.2, 8, 4.3 + offset, 12, 8.3 + offset, 16, 4.3 + offset);
    for (const x of [5, 19]) {
        const p = (phase + (x === 5 ? 0 : 0.35)) % 1;
        ink(cr, blue, 0.9 * wave(p));
        stroke(cr, 1.45, x, p * 8, x, 2 + p * 8);
    }
}

function transfer(cr, t, {violet}) {
    const phase = (t / 1.22) % 1;
    for (let i = 0; i < 4; i++) {
        const p = (phase + i / 4) % 1;
        const x = 1 + 18 * p;
        ink(cr, violet, Math.sin(Math.PI * p) ** 1.5);
        stroke(cr, 2.2, x, 3.5, x + 4, 8, x, 12.5);
    }
}

function ribbon(cr, t, {accent, shine}) {
    for (let j = 0; j < 2; j++) {
        ink(cr, j ? accent : shine, j ? 1 : 0.72);
        cr.setLineWidth(j ? 2.1 : 1.45);
        for (let x = 1; x <= 23; x++) {
            const a = Math.sin(Math.PI * (x - 1) / 22);
            const y = 8 + a * 5.4 * Math.sin(TAU * (x / 18 - t / 2.6) + j * 2.7);
            if (x === 1)
                cr.moveTo(x, y);
            else
                cr.lineTo(x, y);
        }
        cr.stroke();
    }
}

function twinkle(cr, t, {accent, shine}) {
    for (const [x, y, size, delay] of [[7, 8, 6.8, 0], [17, 4, 3.8, 0.32], [19, 12, 3.4, 0.66]]) {
        const intensity = wave(t / 2.6 - delay);
        const r = size * (0.48 + intensity * 0.52);
        ink(cr, delay ? shine : accent, 0.5 + intensity * 0.5);
        cr.save();
        cr.translate(x, y);
        cr.rotate(0.34 * intensity);
        cr.moveTo(0, -r);
        for (let i = 0; i < 4; i++) {
            cr.curveTo(0.18 * r, -0.22 * r, 0.22 * r, -0.18 * r, r, 0);
            cr.rotate(Math.PI / 2);
        }
        cr.fill();
        cr.restore();
    }
}

function battery(cr, t, {green}) {
    ink(cr, green, 0.85);
    cr.setLineWidth(1.5);
    cr.rectangle(1.5, 2.5, 19, 11);
    cr.stroke();
    stroke(cr, 1.6, 23, 6.4, 23, 9.6);
    for (let i = 0; i < 4; i++) {
        ink(cr, green, 0.18 + 0.82 * wave(t / 1.75 - i * 0.17));
        stroke(cr, 2.6, 5 + i * 4, 5.6, 5 + i * 4, 10.4);
    }
}

function current(cr, t, {green, shine}) {
    ink(cr, green, 0.27);
    stroke(cr, 1.4, 1, 8, 23, 8);
    for (const [side, start] of [[1, 1], [-1, 23]]) {
        ink(cr, green);
        dot(cr, start, 8, 1.1);
        const p = (t * 0.8) % 1;
        ink(cr, green, 0.4 + 0.6 * wave(p));
        stroke(cr, 2.2, start + 7 * p * side, 8, start + 10 * p * side, 8);
    }
    const strength = 0.7 + 0.26 * Math.sin(t * TAU * 0.8) ** 2;
    ink(cr, green);
    stroke(cr, 1.8, 7, 8, 9.5, 8, 11.6, 8 - 7 * strength,
        14.1, 8 + 6.5 * strength, 16, 8, 18, 8);
    ink(cr, shine);
    dot(cr, 11.6, 8 - 7 * strength, 1.1);
}

function vinyl(cr, t, {accent, shine}) {
    cr.translate(11, 8);
    ink(cr, accent, 0.27);
    dot(cr, 0, 0, 7.4);
    cr.save();
    cr.rotate(t * TAU / 2.4);
    for (const r of [4.3, 6.4]) {
        ink(cr, accent, 0.92);
        cr.setLineWidth(1.3);
        for (const a of [0, Math.PI]) {
            cr.arc(0, 0, r, a, a + 1.45);
            cr.stroke();
        }
    }
    cr.restore();
    ink(cr, accent);
    dot(cr, 0, 0, 2.6);
    ink(cr, shine);
    dot(cr, 0, 0, 1);
    stroke(cr, 1.4, 10, -6, 10, -1, 6.5, 2.5);
    dot(cr, 6.5, 2.5, 1.4);
}

function waveform(cr, t, {accent, shine}) {
    for (let i = 0; i < 11; i++) {
        const x = 2 + 2 * i;
        const amp = Math.sin(Math.PI * i / 10) * (3.1 + 2.6 * wave(t * 0.95));
        const y = 8 + amp * Math.sin(i * 0.85 - TAU * t * 1.35);
        ink(cr, accent, 0.35);
        stroke(cr, 1.35, x, y, x, 16 - y);
        ink(cr, i === 5 ? shine : accent);
        dot(cr, x, y, 1.1);
    }
}

function halo(cr, t, {blue}) {
    ink(cr, blue);
    stroke(cr, 1.5, 12, 4.5, 12, 11);
    stroke(cr, 1.5, 9.2, 8.2, 12, 11, 14.8, 8.2);
    for (let i = 0; i < 12; i++) {
        const a = (i / 12 + t / 1.8) * TAU;
        ink(cr, blue, 1 - i / 14);
        dot(cr, 12 + 7 * Math.cos(a), 8 + 7 * Math.sin(a), 1.06 - 0.04 * i);
    }
}

function rain(cr, t, {blue}) {
    for (let i = 0; i < 5; i++) {
        const y = ((t * (0.8 + i * 0.06) + i * 0.43) % 1) * 24 - 1;
        for (let j = 0; j < 3; j++) {
            ink(cr, blue, 1 - j * 0.32);
            dot(cr, 4 + 4 * i, y - 3 * j, 1.15);
        }
    }
}

function courier(cr, t, {violet}) {
    ink(cr, violet, 0.85);
    stroke(cr, 1.8, 5, 4, 1.5, 4, 1.5, 12, 5, 12);
    stroke(cr, 1.8, 19, 4, 22.5, 4, 22.5, 12, 19, 12);
    for (const delay of [0, 0.5]) {
        const p = (t / 1.8 + delay) % 1;
        ink(cr, violet, Math.min(1, 3 * wave(p)));
        cr.rectangle(3 + 14 * p, 6, 4, 4);
        cr.fill();
    }
}

function exchange(cr, t, {violet, shine}) {
    cr.translate(12, 8);
    const dx = wave(t / 1.55) * 4;
    for (const color of [violet, shine]) {
        ink(cr, color);
        stroke(cr, 1.8, -10 + dx, -3.3, 6 + dx, -3.3);
        stroke(cr, 1.8, 3 + dx, -6.3, 6 + dx, -3.3, 3 + dx, -0.3);
        cr.rotate(Math.PI);
    }
}

function printer(cr, t, {blue, shine}, style = 0) {
    const p = (t / 1.8) % 1;
    ink(cr, blue, 0.26);
    cr.rectangle(2, 4, 20, 8);
    cr.fill();
    ink(cr, blue);
    cr.setLineWidth(1.4);
    cr.rectangle(2, 4, 20, 8);
    cr.stroke();
    stroke(cr, 1.5, 6, 3, 6, 1, 18, 1, 18, 3);
    ink(cr, shine, 0.55 + 0.45 * wave(t * 2));
    dot(cr, 18.8, 6.5, 1);
    const height = style ? 5 : 2 + 5 * p;
    ink(cr, blue);
    cr.rectangle(6, 8.5, 12, height);
    cr.fill();
    ink(cr, [0.06, 0.17, 0.23]);
    for (let i = 1.5; i < height - 0.4; i += 2)
        stroke(cr, 0.8, 8, 8.5 + i, 15, 8.5 + i);
    if (style) {
        ink(cr, shine);
        const x = 4 + 11 * wave(p);
        stroke(cr, 1.6, x, 6.5, x + 1.8, 6.5);
    }
}

function sheets(cr, t, {blue, shine}) {
    for (let i = 0; i < 3; i++) {
        const p = (t / 2 + i / 3) % 1;
        const x = 2 + p * 11;
        ink(cr, blue, 0.9 * wave(p));
        cr.rectangle(x, 2, 9, 12);
        cr.fill();
        ink(cr, shine, wave(p));
        for (const y of [5, 8, 11])
            stroke(cr, 0.9, x + 2, y, x + 7, y);
    }
}

function done(cr, t, {green}, style = 0) {
    const p = (t / 1.8) % 1;
    cr.translate(12, 8);
    if (style === 1) {
        ink(cr, green, 0.32);
        cr.rectangle(-6, -7, 12, 14);
        cr.fill();
        ink(cr, green);
        cr.setLineWidth(1.3);
        cr.rectangle(-6, -7, 12, 14);
        cr.stroke();
    } else {
        ink(cr, green, 0.35 + 0.45 * wave(p));
        cr.setLineWidth(1.45);
        cr.arc(0, 0, 6.9, 0, TAU);
        cr.stroke();
    }
    ink(cr, green);
    const scale = 0.85 + 0.2 * wave(p);
    cr.scale(scale, scale);
    stroke(cr, 2, -3.8, 0, -1.1, 2.8, 3.8, -2.8);
}

// Style indices are stored in GSettings. The last position is reserved for Off.
export const effects = {
    printing: {title: 'Printing', styles: [
        {name: 'Paper feed', paint: printer}, {name: 'Print head', paint: (cr, t, c) => printer(cr, t, c, 1)},
        {name: 'Pages', paint: sheets}]},
    printed: {title: 'Print completed', styles: [
        {name: 'Checkmark', paint: done}, {name: 'Stamped page', paint: (cr, t, c) => done(cr, t, c, 1)},
        {name: 'Starlight', paint: twinkle}]},
    idle: {title: 'Idle clock', styles: [
        {name: 'Orbit', paint: orbit}, {name: 'Silk waves', paint: ribbon}, {name: 'Starlight', paint: twinkle}]},
    charging: {title: 'Charging', styles: [
        {name: 'Pulse bolt', paint: charge}, {name: 'Battery sweep', paint: battery}, {name: 'Electric current', paint: current}]},
    music: {title: 'Music playback', styles: [
        {name: 'Equalizer', paint: equalizer}, {name: 'Spinning vinyl', paint: vinyl}, {name: 'Waveform', paint: waveform}]},
    download: {title: 'Downloads', styles: [
        {name: 'Falling arrow', paint: download}, {name: 'Orbiting dots', paint: halo}, {name: 'Pixel rain', paint: rain}]},
    transfer: {title: 'File transfers', styles: [
        {name: 'Chevrons', paint: transfer}, {name: 'Moving boxes', paint: courier}, {name: 'Exchange', paint: exchange}]},
};

export function palette({accent, light}) {
    return {
        light,
        accent: accent.slice(1).match(/../g).map(hex => parseInt(hex, 16) / 255),
        shine: light ? [0.4, 0.2, 0.06] : [1, 0.94, 0.78],
        green: light ? [0.01, 0.48, 0.29] : [0.3, 1, 0.64],
        blue: light ? [0.06, 0.37, 0.76] : [0.36, 0.84, 1],
        violet: light ? [0.42, 0.18, 0.74] : [0.79, 0.63, 1],
    };
}

export function paintEffect(cr, width, height, paint, t, colors) {
    cr.save();
    cr.scale(width / 24, height / 16);
    cr.rectangle(0, 0, 24, 16);
    cr.clip();
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineJoin(Cairo.LineJoin.ROUND);
    paint(cr, t, colors);
    cr.restore();
}
