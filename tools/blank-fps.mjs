import { chromium } from 'playwright-core';
const EXE = '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome';
for (const vp of [{width:1280,height:720},{width:320,height:180}]) {
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox','--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: vp });
  await page.setContent('<canvas id="c" width="1280" height="720"></canvas><script>const gl=document.getElementById("c").getContext("webgl");gl.clearColor(0.5,0.6,0.7,1);let n=0;const t0=performance.now();function tick(){n++;gl.clear(gl.COLOR_BUFFER_BIT);if(performance.now()-t0<5000)requestAnimationFrame(tick);else window.__fps=n/5;}requestAnimationFrame(tick);</script>');
  await page.waitForTimeout(6000);
  console.log(vp.width + 'x' + vp.height, 'blank-webgl-clear fps:', await page.evaluate(() => window.__fps));
  await browser.close();
}
