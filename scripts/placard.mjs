// The woman with the board on Today (components/Placard.tsx), from the see-through
// picture in the root `cutouts/`, made from the root placard.png the way
// scripts/cut-out.py makes the others. Cropped just under the board, because
// the green sugar card covers the rest. A new picture needs a new file name.
import sharp from "sharp";
const i = await sharp("../cutouts/placard.png").extract({ left: 0, top: 0, width: 1122, height: 1302 }).resize(750).webp({ quality: 82, alphaQuality: 90 }).toFile("public/img/placard-woman.webp");
console.log(i.width, i.height, Math.round(i.size / 1024) + "KB");
