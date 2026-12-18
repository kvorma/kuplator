import { serve } from 'bun'
import { Config } from '@/config'
import { hxAuthFullPage, hxPubFullPage } from '@/html/index'
import { deepLink, hxPubGet, hxPubPost, isPubEpName } from '@/htmx/ctrl/hxPublic'
import { bye } from '@/htmx/public/login'
import { errorPageResponse, toResponse } from '@/htmx/lib/response'
import { auth, handleSignals, logger, runID, startUp } from '@/main'
import { hxAuthGet } from '@/htmx/ctrl/hxGet'
import { hxAuthPost } from '@/htmx/ctrl/hxPost'
import { isAuthEpName } from '@/htmx/ctrl/urls'
import { isUUID } from './lib/utils'
import { isError } from 'remeda'
import { dbHealthCheck } from './srvs/health'

// Entrypoint

// this will get git commit id when Bun builds bundle for Docker image
declare const BUILD: string

const { port, socket, devMode } = Config

// Db, sessions and caches are ready before the first request is accepted.
// The server is useless without them: stop if startup fails.
try {
  await startUp()
} catch (err) {
  console.log('Fatal: startup failed')
  console.log(err)
  process.exit(1)
}

// Bun.Serve.Options is either a unix socket or hostname + port (an XOR type): pick one whole branch.
// Nginx speaks HTTP/1.1 to the socket, so http2 and reusePort only matter on a port.
const listen = socket
  ? { unix: socket }
  : { hostname: '0.0.0.0', port: port ?? undefined, http2: true, reusePort: false }

let server: Bun.Server<undefined>
try {
  server = serve({
    ...listen,
    tls: undefined, // TLS provided by reverse-proxy
    routes: {
      '/': (req) => {
        const res = auth.getUserSession(req)
        if (!res.ok) return Response.redirect('/login', 302)
        return hxAuthFullPage(res.data.homePage, res.data)
      },
      // in dev, bun servers static assets, in production nginx takes over
      '/public/icons/favicon.png': new Response(await Bun.file('./public/icons/favicon.png').bytes()),
      '/public/manifest.json': new Response(await Bun.file('./public/manifest.json').bytes()),
      '/public/*': { dir: './public' },
      '/photos/*': { dir: Config.baseDir + '/www/photos' },

      '/htmx/auth/:ep': {
        async GET(req) {
          const res = auth.getUserSession(req)
          if (!res.ok) return toResponse(bye(res.error.message))

          const ep = req.params.ep
          return hxAuthGet(req, ep, res.data)
        },
        async POST(req) {
          const res = auth.getUserSession(req)
          if (!res.ok) return toResponse(bye(res.error.message))

          const ep = req.params.ep
          return hxAuthPost(req, ep, res.data)
        },
      },
      '/htmx/pub/:ep': {
        GET(req) {
          const ep = req.params.ep
          return hxPubGet({ req, ep })
        },
        async POST(req) {
          const ep = req.params.ep
          return hxPubPost({ req, ep })
        },
      },
      '/htmx/deep/:ep': {
        GET(req) {
          const ep = req.params.ep
          return isUUID(ep) ? deepLink({ req, ep }) : errorPageResponse(404)
        },
      },
      // health check ep
      '/terve': async () => new Response(await dbHealthCheck()),
      '/*': (req) => {
        const path = new URL(req.url).pathname.replace('/', '')
        logger.debug('catch-all: path = ', path)

        if (isPubEpName(path)) return hxPubFullPage(path)
        if (isAuthEpName(path)) {
          const res = auth.getUserSession(req)
          if (!res.ok) return Response.redirect('/login', 302)
          logger.debug('loading full app page: ', path)
          return hxAuthFullPage(path, res.data)
        }
        logger.debug('404: ', path)
        return errorPageResponse(404)
      },
    },
    // last resort for anything a route did not catch (full pages, email links)
    error(err) {
      logger.error('unhandled error in request:', err)
      return new Response('Internal Server Error', { status: 500, headers: { 'content-type': 'text/plain' } })
    },
    development: devMode && {
      // Enable browser hot reloading in development
      hmr: true,
      // Echo console logs from the browser to the server
      console: true,
    },
  })
} catch (err) {
  console.log('Fatal: could not start server')
  if (isError(err)) console.log(err)
  process.exit(1)
}

handleSignals(server)

logger.info(`🚀 Server running at ${server.url}, pid ${process.pid}, run id ${runID}`)
if (typeof BUILD !== 'undefined') {
  logger.info(`Runtime: Bun v${Bun.version}, App: ${BUILD}\n`)
} else {
  logger.info(`Runtime: Bun v${Bun.version}, App: development`)
}
logger.info(`Mode: ${Config.devMode ? 'development' : 'production'}, log level ${Config.logLevel}`)
if (Config.demoUser) logger.info('Demo login without a password:', Config.demoUser)
