#!/usr/bin/env node
// Take each recording's poster out of the recording itself, at a moment that shows the section at
// work: node scripts/capture-posters.mjs [section]. Needs no shop. Chromium does the reading,
// because the ffmpeg that comes with Playwright writes WebM only.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ROOT } from './lib/env.mjs';

const loops = path.join(ROOT, 'docs-site/public/media/loops');

/**
 * Seconds into the recording. Look at the posters again after a new recording.
 * @type {Record<string, number>}
 */
const MOMENTS = {
  'sp-sticky-atc': 3.2, // the bar at the bottom, another glaze chosen
  'sp-size-guide': 1.6, // the open dialog
  'sp-bundle-builder': 2.3, // two pieces picked
  'sp-trust-badges': 3, // all four badges
  'sp-faq': 3, // one answer open
  'sp-announcement-countdown': 2.3, // the bar with its countdown
};

/** @param {import('@playwright/test').Browser} browser @param {string} name */
export async function capturePoster(browser, name) {
  const page = await browser.newPage();
  const file = readFileSync(path.join(loops, `${name}.webm`)).toString('base64');
  const jpeg = await page.evaluate(
    async ({ src, time }) => {
      const video = document.createElement('video');
      video.muted = true;
      const loaded = new Promise((done, fail) => {
        video.onloadeddata = done;
        video.onerror = () => fail(new Error('The recording cannot be read'));
      });
      video.src = src;
      await loaded;
      if (time >= video.duration) throw new Error(`The recording ends at ${video.duration} s`);
      const there = new Promise((done) => (video.onseeked = done));
      video.currentTime = time;
      await there;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d')?.drawImage(video, 0, 0);
      return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
    },
    { src: `data:video/webm;base64,${file}`, time: MOMENTS[name] },
  );
  await page.close();
  const poster = path.join(loops, `${name}.jpg`);
  writeFileSync(poster, Buffer.from(jpeg, 'base64'));
  console.log(`${name}.jpg ${Math.round(Buffer.byteLength(jpeg, 'base64') / 1024)} KB`);
}

if (process.argv[1] === import.meta.filename) {
  const browser = await chromium.launch();
  for (const name of process.argv[2] ? [process.argv[2]] : Object.keys(MOMENTS))
    await capturePoster(browser, name);
  await browser.close();
}
