const puppeteer = require('puppeteer-core');
const chromium = require('@sparticuz/chromium-min');
const { addExtra } = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');

const puppeteerExtra = addExtra(puppeteer);
puppeteerExtra.use(StealthPlugin());

// URL remote Chromium (dari GitHub Release @sparticuz/chromium)
// Ini biar Vercel nggak perlu nge-bundle file 70MB
const CHROMIUM_REMOTE_PATH = 'https://github.com/Sparticuz/chromium/releases/download/v133.0.0/chromium-v133.0.0-pack.tar';

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method harus POST' });

    const targetUrl = req.body.url;
    const targetEmoji = req.body.emoji || req.body.emojis;

    if (!targetUrl || !targetEmoji) {
        return res.status(400).json({ error: 'Parameter url dan emoji wajib diisi' });
    }

    let browser = null;

    try {
        browser = await puppeteerExtra.launch({
            args: [
                ...chromium.args,
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--single-process' // Wajib buat serverless biar hemat memori
            ],
            defaultViewport: chromium.defaultViewport,
            executablePath: await chromium.executablePath(CHROMIUM_REMOTE_PATH),
            headless: true,
            ignoreHTTPSErrors: true,
        });

        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36');

        // Buka domain target untuk dapat cookie Cloudflare
        await page.goto('https://react.nexapanel.my.id', { waitUntil: 'networkidle2', timeout: 30000 });

        const responseData = await page.evaluate(async (apiUrl, payloadUrl, payloadEmoji) => {
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ url: payloadUrl, emoji: payloadEmoji })
            });
            return await response.json();
        }, 'https://react.nexapanel.my.id/api/react', targetUrl, targetEmoji);

        return res.status(200).json({ success: true, message: 'Reaction berhasil diproses', data: responseData });

    } catch (error) {
        console.error('CRASH LOG:', error); // Ini bakal muncul di Vercel Logs
        return res.status(500).json({ success: false, error: error.message });
    } finally {
        if (browser !== null) await browser.close();
    }
};
