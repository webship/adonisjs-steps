import User from '#models/user'
import { BaseSeeder } from '@adonisjs/lucid/seeders'

/**
 * The accounts of the test suite (webship-js), written by the build: each one is
 * created, or its name and password are set again. WEBSHIP_ACCOUNTS is a JSON
 * list of { email, fullName }; ACCOUNT_PASSWORD is their password. With
 * WEBSHIP_ACCOUNTS_REMOVE=1 the listed accounts are deleted instead.
 */
export default class WebshipAccountsSeeder extends BaseSeeder {
  async run() {
    const accounts: { email: string; fullName: string }[] = JSON.parse(process.env.WEBSHIP_ACCOUNTS || '[]')
    for (const { email, fullName } of accounts) {
      if (process.env.WEBSHIP_ACCOUNTS_REMOVE === '1') {
        await User.query().where('email', email).delete()
        continue
      }
      await User.updateOrCreate({ email }, { fullName, password: process.env.ACCOUNT_PASSWORD || 'dD.123123ddd' })
    }
  }
}
