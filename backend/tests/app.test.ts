import request from 'supertest'
import { describe, expect, it } from 'vitest'
import app from '../src/app'

describe('Groundwave API', () => {
  it('responds to the health check', async () => {
    const response = await request(app).get('/')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ 'health-check': 'OK: top level api working' })
  })

  it('rejects uploads without an encrypted audio file', async () => {
    const response = await request(app).post('/upload').field('key', 'test-key')

    expect(response.status).toBe(400)
    expect(response.body.error).toBe('Encrypted audio file is required')
  })

  it('rejects incomplete unlock requests', async () => {
    const response = await request(app).post('/unlock').send({})

    expect(response.status).toBe(400)
    expect(response.body.error).toBe('Missing unlock fields')
  })
})
