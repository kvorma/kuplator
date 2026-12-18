// Container health check (docker-compose.yml): GET /terve must answer '42'.
// The server listens on a unix socket when SOCKET is set, otherwise on PORT (plain HTTP,
// TLS is terminated by nginx).

const socket = process.env.SOCKET
const url = socket ? 'http://localhost/terve' : `http://localhost:${process.env.PORT ?? 4000}/terve`

const check_temperature = async () => {
  try {
    const res = await fetch(url, { method: 'GET', unix: socket })
    if (!res.ok) {
      console.error('health check failed:', res.status, res.statusText)
      process.exit(1)
    }
    const body = await res.text()
    if (body !== '42') {
      console.error('wrong answer:', body)
      process.exit(1)
    }
    process.exit(0)
  } catch (error) {
    console.error('health check failed', error?.message ?? error)
    process.exit(1)
  }
}

check_temperature()
