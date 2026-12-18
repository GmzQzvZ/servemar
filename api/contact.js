"use strict";

const nodemailer = require("nodemailer");

const brandColors = {
  red: "#f73946",
  blue: "#0c2660",
  lightBlue: "#77c4f7",
  background: "#f4f8fc",
  surface: "#ffffff",
  text: "#66758c",
  border: "#dce8f5"
};

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };

    return entities[character];
  });
}

function validateContactPayload(payload) {
  const nombre = typeof payload.nombre === "string" ? payload.nombre.trim() : "";
  const email = typeof payload.email === "string" ? payload.email.trim() : "";
  const mensaje = typeof payload.mensaje === "string" ? payload.mensaje.trim() : "";

  if (nombre.length < 2 || nombre.length > 100) {
    return { error: "El nombre debe tener entre 2 y 100 caracteres." };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { error: "Ingresá un correo electrónico válido." };
  }

  if (mensaje.length < 5 || mensaje.length > 5000) {
    return { error: "El mensaje debe tener entre 5 y 5000 caracteres." };
  }

  return { nombre, email, mensaje };
}

function createEmailTemplate(payload) {
  const safeName = escapeHtml(payload.nombre);
  const safeEmail = escapeHtml(payload.email);
  const safeMessage = escapeHtml(payload.mensaje).replace(/\n/g, "<br>");

  return `
<div style="font-family: Arial, Helvetica, sans-serif; background-color: ${brandColors.background}; padding: 30px 15px; color: ${brandColors.blue};">
  <div style="max-width: 600px; margin: 0 auto; background-color: ${brandColors.surface}; border-radius: 12px; overflow: hidden; border: 1px solid ${brandColors.border};">
    <div style="background-color: ${brandColors.blue}; padding: 26px 30px; text-align: center;">
      <h2 style="color: ${brandColors.surface}; margin: 0; font-size: 22px;">Nueva consulta recibida</h2>
      <p style="color: ${brandColors.lightBlue}; margin: 8px 0 0; font-size: 14px;">Se recibió un nuevo mensaje desde el sitio web.</p>
    </div>
    <div style="padding: 30px;">
      <p style="font-size: 15px; color: ${brandColors.text}; margin-top: 0;">Hola, recibiste una nueva consulta. Estos son los datos del contacto:</p>
      <div style="margin-top: 24px; padding: 15px; background-color: ${brandColors.background}; border-radius: 8px;">
        <p style="margin: 0 0 6px; color: ${brandColors.text}; font-size: 12px; font-weight: bold; text-transform: uppercase;">Nombre del contacto</p>
        <p style="margin: 0; color: ${brandColors.blue}; font-size: 15px;">${safeName}</p>
      </div>
      <div style="margin-top: 12px; padding: 15px; background-color: ${brandColors.background}; border-radius: 8px;">
        <p style="margin: 0 0 6px; color: ${brandColors.text}; font-size: 12px; font-weight: bold; text-transform: uppercase;">Correo electrónico</p>
        <p style="margin: 0; color: ${brandColors.red}; font-size: 15px;">${safeEmail}</p>
      </div>
      <div style="margin-top: 20px;">
        <p style="margin: 0 0 10px; color: ${brandColors.text}; font-size: 12px; font-weight: bold; text-transform: uppercase;">Mensaje recibido</p>
        <div style="background-color: ${brandColors.background}; border-left: 4px solid ${brandColors.red}; padding: 18px; border-radius: 5px;">
          <p style="margin: 0; color: ${brandColors.blue}; font-size: 15px; line-height: 1.7; white-space: pre-wrap;">${safeMessage}</p>
        </div>
      </div>
    </div>
    <div style="background-color: ${brandColors.background}; border-top: 1px solid ${brandColors.border}; padding: 20px 30px; text-align: center;">
      <p style="margin: 0; color: ${brandColors.text}; font-size: 12px;">Este mensaje fue generado automáticamente desde el formulario de contacto de Servemar.</p>
    </div>
  </div>
</div>`;
}

module.exports = async function contactHandler(request, response) {
  response.setHeader("Content-Type", "application/json");

  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Método no permitido." });
  }

  const payload = validateContactPayload(request.body || {});

  if (payload.error) {
    return response.status(400).json({ error: payload.error });
  }

  const requiredEnvironmentVariables = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "CONTACT_TO"
  ];

  const missingVariable = requiredEnvironmentVariables.find(
    (variable) => !process.env[variable]
  );
  const smtpPassword = (
    process.env.SMTP_PASS ||
    process.env.SMTP_PASSWORD ||
    ""
  ).replace(/\s+/g, "");

  if (missingVariable || !smtpPassword) {
    console.error("Configuración SMTP incompleta:", missingVariable || "SMTP_PASS");
    return response.status(500).json({
      error: "El servidor de correo no está configurado."
    });
  }

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      secure: process.env.SMTP_SECURE !== "false",
      auth: {
        user: process.env.SMTP_USER,
        pass: smtpPassword
      }
    });

    await transporter.sendMail({
      from: `"Formulario Servemar" <${process.env.SMTP_USER}>`,
      to: process.env.CONTACT_TO,
      replyTo: payload.email,
      subject: `Nueva consulta de ${payload.nombre}`,
      text: [
        `Nombre: ${payload.nombre}`,
        `Correo: ${payload.email}`,
        "",
        payload.mensaje
      ].join("\n"),
      html: createEmailTemplate(payload)
    });

    return response.status(200).json({ ok: true });
  } catch (error) {
    console.error("No se pudo enviar el correo:", error);
    return response.status(502).json({
      error: "No se pudo enviar el mensaje. Intentá nuevamente."
    });
  }
};
