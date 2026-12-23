// Runs in the existing LDPublicData Node host, independently of the news feed.
function ldSyncPermits() {
    const key = process.env.LINDONG_BDS_KEY
    if (!/^[\w-]{43}$/.test(key || '')) {
        logger.error('LDCore: missing Xbox permit service key')
        return
    }
    const timers = require('node:timers')
    const file = 'mods/LDCore/state/permits.json'
    let healthy
    function requestPermits() {
        return new Promise((resolve, reject) => {
            const req = https.request({
                hostname: 'ldpass.shangxiaoguan.top', path: '/api/lindong-client/permits',
                method: 'POST', headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json'}
            }, res => {
                if (res.statusCode !== 200) { res.resume(); reject(Error('status')); return }
                const chunks = []
                let size = 0
                res.on('error', reject).on('data', chunk => {
                    size += chunk.length
                    if (size > 1048576) return res.destroy(Error('size'))
                    chunks.push(chunk)
                }).on('end', () => {
                    try {
                        const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
                        if (!Array.isArray(data.entries) || !Number.isSafeInteger(data.issued) ||
                            Math.abs(Date.now() - data.issued) > 5000) throw Error('invalid snapshot')
                        resolve({issued: data.issued, entries: data.entries})
                    } catch (err) { reject(err) }
                })
            })
            const timeout = timers.setTimeout(() => req.destroy(Error('timeout')), 4000)
            req.on('close', () => timers.clearTimeout(timeout)).on('error', reject)
            req.end('{}')
        })
    }
    async function poll() {
        try {
            const snapshot = await requestPermits()
            await fs.promises.writeFile(file + '.next', JSON.stringify(snapshot), {mode: 0o600})
            await fs.promises.rename(file + '.next', file)
            if (!healthy) logger.info('LDCore: Xbox permit sync ready')
            healthy = true
        } catch (_) {
            if (healthy !== false) logger.warn('LDCore: Xbox permit sync unavailable')
            healthy = false
        } finally { timers.setTimeout(poll, 3000) }
    }
    void poll()
}
if (typeof mc !== 'undefined' && fs.existsSync('config/LDCore/require-xbox.flag')) ldSyncPermits()
