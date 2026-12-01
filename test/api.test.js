const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { URL } = require('node:url')
const app = require('../index')

let server
let baseUrl

before(async () => {
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve())
    })
  }
})

async function request(path, options) {
  const response = await globalThis.fetch(`${baseUrl}${path}`, options)
  return { status: response.status, body: await response.json() }
}

test('lists generated products, users and categories', async () => {
  const products = await request('/api/v1/products')
  assert.equal(products.status, 200)
  assert.equal(products.body.length, 100)
  assert.match(products.body[0].id, /^[0-9a-f-]{36}$/i)
  assert.equal(typeof products.body[0].name, 'string')
  assert.equal(typeof products.body[0].price, 'number')
  assert.ok(new URL(products.body[0].image))

  const users = await request('/api/v1/users?size=2')
  assert.equal(users.status, 200)
  assert.equal(users.body.length, 2)
  assert.equal(typeof users.body[0].user, 'string')

  const categories = await request('/api/v1/categories?size=2')
  assert.equal(categories.status, 200)
  assert.equal(categories.body.length, 2)
  assert.equal(typeof categories.body[0].category, 'string')
})

test('validates input and supports product creation, update and deletion', async () => {
  const json = body => ({
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

  const invalid = await request('/api/v1/products', {
    method: 'POST',
    ...json({ name: 'x' }),
  })
  assert.equal(invalid.status, 400)
  const products = await request('/api/v1/products')
  assert.equal(products.body.length, 100)

  const created = await request('/api/v1/products', {
    method: 'POST',
    ...json({ name: 'Keyboard', price: 25, image: 'https://example.com/image.jpg' }),
  })
  assert.equal(created.status, 201)
  assert.equal(created.body.name, 'Keyboard')

  const updated = await request(`/api/v1/products/${created.body.id}`, {
    method: 'PATCH',
    ...json({ price: 50 }),
  })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.price, 50)

  const deleted = await request(`/api/v1/products/${created.body.id}`, { method: 'DELETE' })
  assert.equal(deleted.status, 200)
  assert.equal(deleted.body.id, created.body.id)

  const missing = await request(`/api/v1/products/${created.body.id}`, { method: 'DELETE' })
  assert.equal(missing.status, 404)
})
