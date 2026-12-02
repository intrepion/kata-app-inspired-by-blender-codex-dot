# Formyard authored coverage

With Node 24, run `npm ci --prefix .github/coverage`, then `npm --prefix .github/coverage run report`.
This reports all authored runtime TypeScript and the local preview server. It uses the shipped geometry/model suite, DOM and Canvas fixtures exercising the actual editor handlers and renderer draw calls, and exact ordinary loopback asset serving. The fixtures do not establish raster appearance in a real browser. The report changes no runtime files and imposes no coverage gate.
