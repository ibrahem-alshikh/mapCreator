// @name ظلال ذهبية
// مثال لفلتر JavaScript: يلوّن الظلال باللون الأزرق والإضاءات بالذهبي (Split toning)
// المتغيرات المتاحة: img (ImageData) و h (أدوات) و ctx ({ zoom, gsd, preview })
const shadow = [30, 60, 120], light = [255, 196, 90];
return h.map(img, (r, g, b, a) => {
  const t = h.lum(r, g, b) / 255;
  const tone = t < 0.5 ? shadow : light;
  const k = Math.abs(t - 0.5) * 0.5;
  return [r + (tone[0] - r) * k, g + (tone[1] - g) * k, b + (tone[2] - b) * k, a];
});
