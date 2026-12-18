import { HtmlE } from './page'

export function Page404() {
  return (
    <HtmlE title="Page not found">
      <main>
        <h1>404 Page Not Found</h1>
        <p>
          <a href="/">return to home page</a>
        </p>
      </main>
    </HtmlE>
  )
}
