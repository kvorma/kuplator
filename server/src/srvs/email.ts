import type { TestAccount, Transporter } from 'nodemailer'
import nodemailer from 'nodemailer'
import { logger } from '@/lib/logger'
import { Config, Secret } from '@/config'

let transporter: Transporter | null = null
let testAccount: TestAccount | null = null

export interface Email {
  to: string
  subject: string
  msg: string
  url: string
}

// Is the mail service reachable? Connects and logs in to the SMTP server without sending.
// Used before a signup / reset is stored, so that "mail is down" can be told to everyone,
// whether the address is known or not.

export const emailReady = async (): Promise<boolean> => {
  try {
    if (Config.emailMode === 'ethereal') {
      await createTestAccount()
    } else {
      createTransporter()
    }
    if (!transporter) return false
    await transporter.verify()
    return true
  } catch (err) {
    logger.error('mail service is not available:', err)
    return false
  }
}

export const emailLink = async (email: Email) => {
  if (Config.emailMode === 'ethereal') {
    await createTestAccount()
  } else {
    createTransporter()
  }
  if (!transporter) {
    logger.error('Could not create transporter - email not sent')
    return
  }

  const to = Config.emailMode === 'user' ? email.to : Config.emailMode

  // Send validation message
  const info = await transporter.sendMail({
    from: `"Kuplator" <${Secret.mailFrom}>`,
    to: to,
    subject: email.subject,
    text: `${email.msg}

${email.url}`,
    html: `<p>${email.msg}</p><a href=${email.url}>${email.url}</a>`,
  })

  logger.info('Registration message sent:', info.messageId)
  if (Config.emailMode === 'ethereal') {
    logger.info('Ethereal preview:', nodemailer.getTestMessageUrl(info))
  }
}

const createTestAccount = async () => {
  // Create a test account automatically
  if (!testAccount) {
    testAccount = await nodemailer.createTestAccount()
  }
  logger.debug('Creating test account and transporter:', testAccount.user)
  // Create a transporter using the test account
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    })
  }
}

const createTransporter = () => {
  // Create a transporter using SMTP
  transporter = nodemailer.createTransport({
    host: Secret.smtpHost,
    port: Secret.smtpPort,
    secure: false, // use STARTTLS (upgrade connection to TLS after connecting) when the server offers it
    auth: {
      user: Secret.smtpUser,
      pass: Secret.smtpPass,
    },
  })
}
