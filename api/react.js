const puppeteer = require('puppeteer-core');
const chromium = require('@sparticuz/chromium');
const { addExtra } = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');

const puppeteerExtra = addExtra(puppeteer);
puppeteerExtra.use(StealthPlugin());

module.exports = async (req, res) => {
    // CORS (biar bisa diakses dari Android)
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method harus POST' });
    }

    const { url, emoji } = req.body;

    if (!url || !emoji) {
        return res.status(400).json({ error: 'Parameter url dan emoji wajib diisi' });
    }

    let browser = null;

    try {
        // 1. Launch Chromium (Khusus Vercel)
        browser = await puppeteerExtra.launch({
            args: chromium.args,
            defaultViewport: chromium.defaultViewport,
            executablePath: await chromium.executablePath(),
            headless: chromium.headless,
            ignoreHTTPSErrors: true,
        });

        const page = await browser.newPage();
        
        // 2. Set User-Agent Mobile biar mirip HP
        await page.setUserAgent('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36');

        // 3. Buka domain target dulu buat dapetin cookie Cloudflare
        console.log('Membuka halaman target...');
        await page.goto('https://react.nexapanel.my.id', { waitUntil: 'networkidle2', timeout: 30000 });

        // 4. Eksekusi Fetch API dari dalam browser
        console.log('Mengirim request reaction...');
        const responseData = await page.evaluate(async (apiUrl, payloadUrl, payloadEmoji) => {
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({
                    url: payloadUrl,
                    emoji: payloadEmoji // Sesuaikan key ini jika API nexapanel pakai 'emojis'
                })
            });

            if (!response.ok) {
                return { status: response.status, error: await response.text() };
            }
            return await response.json();
        }, 'https://react.nexapanel.my.id/api/react', url, emoji); 
        // CATATAN: Ganti 'https://react.nexapanel.my.id/api/react' dengan endpoint POST yang benar jika bukan /api/react

        res.status(200).json({
            success: true,
            message: 'Reaction berhasil diproses',
            data: responseData
        });

    } catch (error) {
        console.error('Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    } finally {
        if (browser !== null) {
            await browser.close();
        }
    }
};
