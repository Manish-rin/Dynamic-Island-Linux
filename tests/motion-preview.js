// Render the same Cairo paths used by Shell and Preferences, with sample colors.
// Run with gjs -m tests/motion-preview.js <empty frame directory>.
import Cairo from 'cairo';
import {effects, paintEffect, palette} from '../extension/effects.js';

const colors = palette({accent: '#ff9971', light: false});
const frames = 130;
for (let frame = 0; frame < frames; frame++) {
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, 774, 422);
    const cr = new Cairo.Context(surface);
    cr.setSourceRGB(0.09, 0.09, 0.115);
    cr.paint();
    let y = 43;
    for (const [kind, group] of Object.entries(effects)) {
        cr.selectFontFace('Lato', Cairo.FontSlant.NORMAL, Cairo.FontWeight.BOLD);
        cr.setFontSize(16);
        cr.setSourceRGB(0.94, 0.93, 0.96);
        cr.moveTo(24, y + 5);
        cr.showText(group.title);
        let x = 164;
        for (const {name, paint} of group.styles) {
            cr.newPath();
            cr.arc(x + 21, y, 21, Math.PI / 2, 1.5 * Math.PI);
            cr.arc(x + 165, y, 21, 1.5 * Math.PI, 2.5 * Math.PI);
            cr.closePath();
            cr.setSourceRGB(0.045, 0.045, 0.066);
            cr.fillPreserve();
            cr.setSourceRGBA(1, 1, 1, 0.15);
            cr.setLineWidth(1);
            cr.stroke();
            cr.save();
            cr.translate(x + 14, y - 12);
            const t = frame / 25;
            paintEffect(cr, 36, 24, paint, kind === 'idle' ? t % 2.6 : t, colors);
            cr.restore();
            cr.selectFontFace('Lato', Cairo.FontSlant.NORMAL, Cairo.FontWeight.NORMAL);
            cr.setFontSize(15);
            cr.setSourceRGB(0.92, 0.91, 0.95);
            cr.moveTo(x + 60, y + 5);
            cr.showText(name);
            x += 199;
        }
        y += 56;
    }
    cr.$dispose();
    surface.writeToPNG(ARGV[0] + '/' + frame + '.png');
}
