export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSenderPort {
  isConfigured(): boolean;
  sendEmail(message: EmailMessage): Promise<void>;
}
