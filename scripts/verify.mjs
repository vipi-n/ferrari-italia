import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';

const outDir = path.resolve('renders_458_live');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=metal',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--window-size=1600,900',
  ],
});

const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(err.message));

await page.goto('http://127.0.0.1:5188/', { waitUntil: 'networkidle' });
await page.waitForFunction(() => Boolean(window.__FERRARI_ITALIA__), { timeout: 25000 });
await page.waitForTimeout(1000);

const perf = await page.evaluate(async () => {
  let frames = 0;
  const t0 = performance.now();
  await new Promise((r) => {
    const tick = () => {
      frames++;
      if (performance.now() - t0 >= 1400) r();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const dt = (performance.now() - t0) / 1000;
  return { measuredFps: Math.round(frames / dt), state: window.__FERRARI_ITALIA__.getState() };
});
console.log('LIVE_PERF:', perf);

const bodyText = await page.evaluate(() => window.__FERRARI_ITALIA__.getBodyText());
console.log('BODY_TEXT_LENGTH:', bodyText.length, JSON.stringify(bodyText));

const shots = [
  {
    name: '01_front_34_golden_ocean',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.38);
      window.__FERRARI_ITALIA__.teleportToU(0.03, 185);
      window.__FERRARI_ITALIA__.setCinemaShot('hero_front_34');
    },
  },
  {
    name: '02_badges_closeup_wheel_side',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.18);
      window.__FERRARI_ITALIA__.teleportToU(0.035, 0);
      window.__FERRARI_ITALIA__.setCinemaShot('driver_wheel_dolly');
    },
  },
  {
    name: '03_ocean_midday_sunny',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.04);
      window.__FERRARI_ITALIA__.teleportToU(0.045, 200);
      window.__FERRARI_ITALIA__.setCinemaShot('side_profile_rolling');
    },
  },
  {
    name: '04_mountain_pass_golden',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.36);
      window.__FERRARI_ITALIA__.teleportToU(0.47, 195);
      window.__FERRARI_ITALIA__.setCinemaShot('hero_rear_34');
    },
  },
  {
    name: '05_mountain_pass_summit_vista',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.12);
      window.__FERRARI_ITALIA__.teleportToU(0.585, 210);
      window.__FERRARI_ITALIA__.setPlayableMode('chase');
    },
  },
  {
    name: '06_starry_night_ocean_moon',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.99);
      window.__FERRARI_ITALIA__.teleportToU(0.032, 185);
      window.__FERRARI_ITALIA__.setCinemaShot('hero_front_34');
    },
  },
  {
    name: '07_starry_night_mountain_road',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.99);
      window.__FERRARI_ITALIA__.teleportToU(0.46, 190);
      window.__FERRARI_ITALIA__.setPlayableMode('chase');
    },
  },
  {
    name: '08_sunset_viaduct_cove',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.58);
      window.__FERRARI_ITALIA__.teleportToU(0.32, 220);
      window.__FERRARI_ITALIA__.setCinemaShot('viaduct_aerial_crane');
    },
  },
  {
    name: '16_sunset_ocean_horizon',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.58);
      window.__FERRARI_ITALIA__.teleportToU(0.034, 195);
      window.__FERRARI_ITALIA__.setCinemaShot('hero_front_34');
    },
  },
  {
    name: '09_cockpit_steering_badge',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.38);
      window.__FERRARI_ITALIA__.teleportToU(0.04, 190);
      window.__FERRARI_ITALIA__.setPlayableMode('cockpit');
    },
  },
  {
    name: '11_real_italian_homes_positano',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.24);
      window.__FERRARI_ITALIA__.teleportToU(0.044, 175);
      window.__FERRARI_ITALIA__.setCinemaShot('hero_rear_34');
    },
  },
  {
    name: '12_ocean_tides_surf',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.08);
      window.__FERRARI_ITALIA__.teleportToU(0.315, 190);
      window.__FERRARI_ITALIA__.setCinemaShot('viaduct_aerial_crane');
    },
  },
  {
    name: '13_jungle_crossing_day',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.24);
      window.__FERRARI_ITALIA__.teleportToU(0.715, 185);
      window.__FERRARI_ITALIA__.setPlayableMode('chase');
    },
  },
  {
    name: '14_jungle_crossing_starry_night',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.98);
      window.__FERRARI_ITALIA__.teleportToU(0.735, 185);
      window.__FERRARI_ITALIA__.setPlayableMode('chase');
    },
  },
  {
    name: '15_tuscan_cypress_real_trees',
    fn: () => {
      window.__FERRARI_ITALIA__.setTimeOfDay(0.24);
      window.__FERRARI_ITALIA__.teleportToU(0.845, 175);
      window.__FERRARI_ITALIA__.setPlayableMode('chase');
    },
  },
];

// Trigger user click to unlock and exercise the new physically-modeled Ferrari 458 F136 V8 audio engine!
await page.mouse.click(800, 450);
await page.waitForTimeout(250);

for (const s of shots) {
  await page.evaluate(s.fn);
  await page.waitForTimeout(260);
  const fp = path.join(outDir, `${s.name}.png`);
  await page.screenshot({ path: fp });
  const st = await page.evaluate(() => window.__FERRARI_ITALIA__.getState());
  console.log('CAPTURED:', s.name, st);
}

// Test Day/Night slider DOM interaction + zero speedometer + macro zoom onto wheel/fender badge!
const hasSpeedo = await page.evaluate(() => Boolean(document.getElementById('tach-cluster')));
const hasSlider = await page.evaluate(() => Boolean(document.getElementById('day-night-slider')));
const hasTimeBtn = await page.evaluate(() => Boolean(document.getElementById('btn-time')));
await page.evaluate(() => {
  const sl = document.getElementById('day-night-slider');
  sl.value = '990';
  sl.dispatchEvent(new Event('input', { bubbles: true }));
});
const sliderState = await page.evaluate(() => window.__FERRARI_ITALIA__.getState());
console.log('SLIDER_CHECK:', { hasSpeedo, hasSlider, hasTimeBtn, sliderTimeOfDay: sliderState.timeOfDay, sliderPreset: sliderState.preset });

// Macro zoom close-up right onto front wheel cap & side Scuderia shield logo using mouse wheel!
await page.evaluate(() => {
  window.__FERRARI_ITALIA__.setTimeOfDay(0.14);
  window.__FERRARI_ITALIA__.teleportToU(0.04, 0);
  window.__FERRARI_ITALIA__.setCinemaShot('driver_wheel_dolly');
});
await page.waitForTimeout(180);
await page.mouse.move(800, 450);
await page.mouse.wheel(0, -680);
await page.waitForTimeout(380);
await page.screenshot({ path: path.join(outDir, '10_macro_ferrari_logos.png') });

console.log('ERRORS:', errors);

await browser.close();
if (hasSpeedo) process.exit(3);
if (!hasSlider) process.exit(4);
if (hasTimeBtn) process.exit(5);
if (bodyText.length > 0) process.exit(2);
if (errors.length > 0) process.exit(1);
