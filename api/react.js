const puppeteer = require('puppeteer-core');
const chromium = require('@sparticuz/chromium');
const { addExtra } = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');

const puppeteerExtra = addExtra(puppeteer);
puppeteerExtra.use(StealthPlugin());

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method harus POST' });
    }

    const targetUrl = req.body.url;
    const targetEmoji = req.body.emoji || req.body.emojis;

    if (!targetUrl || !targetEmoji) {
        return res.status(400).json({ error: 'Parameter url dan emoji wajib diisi' });
    }

    let browser = null;

    try {
        browser = await puppeteerExtra.launch({
            args: chromium.args,
            defaultViewport: chromium.defaultViewport,
            executablePath: await chromium.executablePath(),
            headless: chromium.headless,
            ignoreHTTPSErrors: true,
        });

        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36');

        await page.goto('https://react.nexapanel.my.id', { waitUntil: 'networkidle2', timeout: 30000 });

        const responseData = await page.evaluate(async (apiUrl, payloadUrl, payloadEmoji) => {
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({
                    url: payloadUrl,
                    emoji: payloadEmoji
                })
            });
            return await response.json();
        }, 'https://react.nexapanel.my.id/api/react', targetUrl, targetEmoji); 

        return res.status(200).json({
            success: true,
            message: 'Reaction berhasil diproses',
            data: responseData
        });

    } catch (error) {
        console.error('Error:', error.message);
        return res.status(500).json({ success: false, error: error.message });
    } finally {
        if (browser !== null) {
            await browser.close();
        }
    }
};
