import email from "infra/email";

export async function sendPasswordChangedNotice(recipient: string) {
  // Send only after the credential transaction commits. Delivery cannot undo it.
  try {
    await email.send({
      from: "Museu Flora <contato@gwalchmei.com.br>",
      to: recipient,
      subject: "Sua senha foi alterada | Museu Flora",
      text: "A senha da sua conta no Museu Flora foi alterada. Todas as sessões anteriores foram encerradas e os links anteriores de recuperação de senha e troca de e-mail foram cancelados.\n\nSe você não reconhece esta alteração, recupere sua senha pelo site do museu ou entre em contato pelo endereço contato@gwalchmei.com.br.\n\nMuseu Flora",
    });
    return true;
  } catch {
    console.error("Falha na entrega do aviso de alteração de senha.");
    return false;
  }
}
