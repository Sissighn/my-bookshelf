import { expect, test } from 'vitest'
import { webBuild } from '../../src/lib/webBuild.js'

const js = '<script type="module" src="/assets/index-App123.js"></script>'
const css = '<link rel="stylesheet" href="/assets/index-Css123.css">'

test('identifies the running build by its script and stylesheet', () => {
  expect(webBuild(js + css)).toBe('/assets/index-App123.js /assets/index-Css123.css')
  expect(webBuild(css + js + '<link href="https://fonts.example/styles.css">')).toBe(webBuild(js + css))
  expect(webBuild(js + css.replace('Css123', 'Css456'))).not.toBe(webBuild(js + css))
})

test('ignores a response without a built app entry', () => {
  expect(webBuild('<!doctype html><title>Unavailable</title>')).toBe('')
  expect(webBuild('<script src="/src/main.jsx"></script>')).toBe('')
})
