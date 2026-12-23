// Read only the server-observed identity, never the player's display nickname.
function ldPermitMatches(player) {
    try {
        const settings = String(File.readFrom('server.properties')).split(/\r?\n/)
            .filter(line => /^\s*online-mode\s*=/i.test(line))
        if (settings.length !== 1 || !/^\s*online-mode\s*=\s*true\s*$/i.test(settings[0])) return false
        const snapshot = JSON.parse(File.readFrom('mods/LDCore/state/permits.json'))
        const now = Date.now()
        const xuid = player.xuid
        if (typeof xuid !== 'string' || !/^[1-9]\d{5,19}$/.test(xuid) ||
            typeof player.realName !== 'string' || !player.realName) return false
        if (!Number.isSafeInteger(snapshot.issued) || snapshot.issued > now + 5000 ||
            now - snapshot.issued > 15000 || !Array.isArray(snapshot.entries)) return false
        return snapshot.entries.some(e => e.account === player.realName && e.xuid === xuid &&
            Number.isSafeInteger(e.until) && e.until > now && e.until <= snapshot.issued + 180000)
    } catch (_) { return false }
}
function ldCheckJoin(player) {
    if (!ldEnforceXbox || player.isSimulatedPlayer() || ldPermitMatches(player)) return true
    try { player.kick('未检测到匹配的临东通入服许可，请核对 Xbox 绑定并从临东启动器重新进入。') }
    catch (_) { logger.warn('LDCore: Xbox permission denied before join') }
    return false
}
const ldEnforceXbox = File.exists('config/LDCore/require-xbox.flag')
if (ldEnforceXbox) mc.listen('onPreJoin', ldCheckJoin)
