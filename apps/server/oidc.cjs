const oidc = require('openid-client')

const issuer = 'https://sso.gamstek.info'
const clientId = 'masspec'
const origin = 'https://masspec.gamstek.info'
const callback = '/oauth2/callback'
const cookieName = '__Host-masspec-session'
const lifetime = 8 * 3600

function readCookie(req, name) {
  const prefix = name + '='
  return req.headers.cookie?.split(/;\s*/).find(item => item.startsWith(prefix))?.slice(prefix.length)
}

function cookie(name, value, seconds) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconds}`
}

function createAuth(group, options = {}) {
  if (!group || !/^[a-zA-Z0-9_.-]+$/.test(group)) throw Error('MSL_SSO_GROUP is required')
  const pending = new Map(), sessions = new Map()
  let discovery
  const config = () => discovery ??= oidc.discovery(new URL(issuer), clientId,
    {id_token_signed_response_alg:'RS256'}, oidc.None(), {
      ...options, timeout: 5, execute:[oidc.enableNonRepudiationChecks]
    }).catch(error => { discovery = undefined; throw error })

  const timer = setInterval(() => {
    for (const map of [pending,sessions]) for (const [key,value] of map) {
      if (value.expires <= Date.now()) map.delete(key)
    }
  },60000)
  timer.unref()

  function updateTokens(session, tokens) {
    const seconds = tokens.expiresIn() ?? 3600
    session.token = tokens.access_token
    session.refresh = tokens.refresh_token ?? session.refresh
    session.refreshAt = Date.now() + Math.max(0, seconds - 60) * 1000
  }

  async function renew(client, session) {
    const tokens = await oidc.refreshTokenGrant(client, session.refresh)
    const claims = tokens.claims()
    if (claims && (claims.sub !== session.sub || claims.owner !== 'gamstek')) {
      throw Object.assign(Error('Refresh identity mismatch'), {error:'invalid_grant'})
    }
    updateTokens(session, tokens)
  }

  async function verify(sid) {
    const session = sessions.get(sid)
    if (!session || session.expires <= Date.now()) return {status:401}
    try {
      const client = await config()
      // Rotation invalidates the previous token. Share one refresh across tabs.
      if (session.refresh && Date.now() >= session.refreshAt) {
        session.renewing ??= renew(client, session).finally(() => { session.renewing = null })
        await session.renewing
      }
      const token = session.token
      let info
      try {
        info = await oidc.fetchUserInfo(client, token, session.sub)
      } catch (error) {
        if (!session.renewing && session.token === token) throw error
        await session.renewing
        info = await oidc.fetchUserInfo(client, session.token, session.sub)
      }
      if (sessions.get(sid) !== session || session.expires <= Date.now()) return {status:401}
      if (info.iss !== issuer || info.aud !== clientId || info.activeAccountBlocked !== false ||
          info.accountDeleted !== false || !info.userId || !Array.isArray(info.groups) || !info.groups.includes(group)) {
        sessions.delete(sid)
        return {status:403}
      }
      return {status:202, subject:session.sub, name:info.name}
    } catch (error) {
      if (error.error === 'invalid_grant' || error.error === 'invalid_token' || [401,403].includes(error.response?.status)) {
        sessions.delete(sid)
        return {status:error.response?.status === 403 ? 403 : 401}
      }
      return {status:503}
    }
  }

  async function login(req,res) {
    if (pending.size + sessions.size >= 5000) return res.writeHead(429).end()
    const state = oidc.randomState(), binding = oidc.randomState(), nonce = oidc.randomNonce()
    const verifier = oidc.randomPKCECodeVerifier()
    const location = oidc.buildAuthorizationUrl(await config(), {
      redirect_uri: origin+callback, response_type:'code', scope:'openid profile', state, nonce,
      code_challenge_method:'S256', code_challenge:await oidc.calculatePKCECodeChallenge(verifier)
    })
    pending.set(state,{binding,nonce,verifier,expires:Date.now()+300000})
    res.writeHead(303,{'Set-Cookie':cookie('__Host-msl-'+state,binding,300),Location:location.href}).end()
  }

  async function complete(req,res) {
    const url = new URL(req.url,origin)
    const state = url.searchParams.get('state'), flow = pending.get(state)
    if (!flow || flow.expires<=Date.now() || flow.binding!==readCookie(req,'__Host-msl-'+state)) {
      return res.writeHead(403).end('Login expired. Open the workbench again.')
    }
    pending.delete(state)
    const clear = cookie('__Host-msl-'+state,'',0)
    res.setHeader('Set-Cookie',clear)
    const tokens = await oidc.authorizationCodeGrant(await config(),url,{
      pkceCodeVerifier:flow.verifier,expectedState:state,expectedNonce:flow.nonce,idTokenExpected:true
    })
    const claims = tokens.claims()
    if (claims?.owner!=='gamstek' || !/^[a-zA-Z0-9_-]{1,128}$/.test(claims.sub || '') || !tokens.access_token) {
      return res.writeHead(403).end()
    }
    const sid = oidc.randomState()
    const ttl = tokens.refresh_token ? lifetime : Math.min(lifetime,tokens.expiresIn() ?? 3600)
    const session = {sub:claims.sub,expires:Date.now()+ttl*1000}
    updateTokens(session,tokens)
    sessions.set(sid,session)
    const checked = await verify(sid)
    if (checked.status!==202) {
      sessions.delete(sid)
      return res.writeHead(checked.status).end('Unable to authorize this account')
    }
    sessions.delete(readCookie(req,cookieName))
    res.writeHead(303,{'Set-Cookie':[clear,cookie(cookieName,sid,ttl)],Location:'/'}).end()
  }

  async function logout(sid,res) {
    const session = sessions.get(sid)
    sessions.delete(sid)
    res.setHeader('Set-Cookie',cookie(cookieName,'',0))
    if (session) {
      await session.renewing?.catch(() => {})
      try { await oidc.tokenRevocation(await config(), session.token, {token_type_hint:'access_token'}) }
      catch { console.warn('Casdoor token revocation unavailable; local session cleared') }
    }
  }
  return {verify,login,complete,logout,session:req=>readCookie(req,cookieName),close:()=>clearInterval(timer)}
}
module.exports = {createAuth,callback}
