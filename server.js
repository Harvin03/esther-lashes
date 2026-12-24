require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(cors());

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/esther_lashes';
const JWT_SECRET = process.env.JWT_SECRET || 'clave_secreta_esther_lashes_2026';

mongoose.connect(MONGO_URI)
    .then(async () => {
        console.log('✨ Conectado exitosamente a MongoDB en la nube');
        await crearAdminInicial();
    })
    .catch(err => console.log('Error de conexión:', err));

// ==========================================
// 1. MODELOS DE MONGOOSE
// ==========================================

const UserSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, default: 'empleado' },
    createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', UserSchema);

const ServiceSchema = new mongoose.Schema({
    nombre: { type: String, required: true },
    categoria: { type: String, required: true },
    precio: { type: Number, required: true },
    insumosNecesarios: [{
        inventoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory' },
        cantidadConsumida: { type: Number, required: true }
    }]
});
const Service = mongoose.model('Service', ServiceSchema);

const InventorySchema = new mongoose.Schema({
    nombreItem: { type: String, required: true },
    cantidadStock: { type: Number, required: true },
    unidadMedida: { type: String, required: true },
    precioCompra: { type: Number, required: true }
});
const Inventory = mongoose.model('Inventory', InventorySchema);

const SaleSchema = new mongoose.Schema({
    clientName: { type: String, required: true },
    services: [{
        serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service' },
        nombreServicio: String,
        categoria: { type: String, default: '' },
        precioUnitario: Number
    }],
    metodoPago: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
});
const Sale = mongoose.model('Sale', SaleSchema);

const closureSchema = new mongoose.Schema({
    totalIngresos: Number,
    cantidadServicios: Number,
    totalEfectivo: Number,
    totalTransferencia: Number,
    totalTarjeta: Number,
    ventasIncluidas: Array,
    fechaCierre: { type: Date, default: Date.now }
});
const Closure = mongoose.model('Closure', closureSchema);

const ExpenseSchema = new mongoose.Schema({
    descripcion: { type: String, required: true },
    monto: { type: Number, required: true },
    createdAt: { type: Date, default: Date.now }
});
const Expense = mongoose.model('Expense', ExpenseSchema);

const ReportRecipientSchema = new mongoose.Schema({
    tipo: { type: String, enum: ['email', 'whatsapp'], required: true },
    valor: { type: String, required: true },
    ultimoEnvioClave: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now }
});
const ReportRecipient = mongoose.model('ReportRecipient', ReportRecipientSchema);

// ==========================================
// CREAR ADMIN AUTOMÁTICO SI NO EXISTE
// ==========================================
async function crearAdminInicial() {
    try {
        const count = await User.countDocuments();
        if (count === 0) {
            const hashedPassword = await bcrypt.hash('admin123', 10);
            const admin = new User({
                username: 'admin',
                password: hashedPassword,
                role: 'admin'
            });
            await admin.save();
            console.log('👑 Usuario Administrador inicial creado: admin / admin123');
        }
    } catch (err) {
        console.error('Error al crear admin inicial:', err);
    }
}

// ==========================================
// 2. RUTAS DE AUTENTICACIÓN Y USUARIOS
// ==========================================

app.post('/api/auth/login', async (req, res) => {
    try {
        let { username, password } = req.body;
        if (!username || !password) {
            return res.status(400).json({ error: 'Faltan datos de usuario o contraseña.' });
        }

        const usernameTrimmed = username.trim();
        const passwordTrimmed = password.trim();

        const user = await User.findOne({
            username: { $regex: new RegExp(`^${usernameTrimmed}$`, 'i') }
        });
        if (!user) {
            return res.status(400).json({ error: 'Usuario o contraseña incorrectos.' });
        }

        const isMatch = await bcrypt.compare(passwordTrimmed, user.password);
        if (!isMatch) {
            return res.status(400).json({ error: 'Usuario o contraseña incorrectos.' });
        }

        const token = jwt.sign(
            { id: user._id, username: user.username, role: user.role },
            JWT_SECRET,
            { expiresIn: '12h' }
        );

        res.json({ token, user: { username: user.username, role: user.role } });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/users', async (req, res) => {
    try {
        let { username, password, role } = req.body;
        if (!username || !password) {
            return res.status(400).json({ error: 'Faltan datos obligatorios.' });
        }

        const usernameTrimmed = username.trim().toLowerCase();
        const passwordTrimmed = password.trim();

        const existingUser = await User.findOne({ username: usernameTrimmed });
        if (existingUser) {
            return res.status(400).json({ error: 'El nombre de usuario ya existe.' });
        }

        const hashedPassword = await bcrypt.hash(passwordTrimmed, 10);
        const newUser = new User({ username: usernameTrimmed, password: hashedPassword, role });
        await newUser.save();

        res.status(201).json({ message: 'Usuario creado con éxito' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/users', async (req, res) => {
    try {
        const users = await User.find({}, '-password');
        res.json(users);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/users/:id', async (req, res) => {
    try {
        await User.findByIdAndDelete(req.params.id);
        res.json({ message: 'Usuario eliminado correctamente' });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar el usuario' });
    }
});

// ==========================================
// 3. RUTAS DE LA API
// ==========================================

app.get('/api/services', async (req, res) => {
    try {
        const services = await Service.find();
        res.json(services);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/services', async (req, res) => {
    try {
        const newService = new Service(req.body);
        await newService.save();
        res.status(201).json(newService);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/services/:id', async (req, res) => {
    try {
        await Service.findByIdAndDelete(req.params.id);
        res.json({ message: 'Servicio eliminado' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/inventory', async (req, res) => {
    try {
        const items = await Inventory.find();
        res.json(items);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/inventory', async (req, res) => {
    try {
        const newItem = new Inventory(req.body);
        await newItem.save();
        res.status(201).json(newItem);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/inventory/:id', async (req, res) => {
    try {
        const updatedItem = await Inventory.findByIdAndUpdate(req.params.id, req.body, { new: true });
        res.json(updatedItem);
    } catch (err) {
        res.status(500).json({ error: 'Error al actualizar el insumo' });
    }
});

app.delete('/api/inventory/:id', async (req, res) => {
    try {
        await Inventory.findByIdAndDelete(req.params.id);
        res.json({ message: 'Insumo eliminado correctamente' });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar el insumo' });
    }
});

app.get('/api/sales', async (req, res) => {
    try {
        const sales = await Sale.find().sort({ createdAt: -1 });
        res.json(sales);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/sales', async (req, res) => {
    try {
        const { clientName, services, metodoPago } = req.body;
        const serviciosEnriquecidos = [];

        if (services && services.length > 0) {
            for (const item of services) {
                const serviceData = await Service.findById(item.serviceId);
                serviciosEnriquecidos.push({
                    serviceId: item.serviceId,
                    nombreServicio: item.nombreServicio || (serviceData ? serviceData.nombre : 'Servicio'),
                    categoria: item.categoria || (serviceData ? serviceData.categoria : ''),
                    precioUnitario: Number(item.precioUnitario) || 0
                });

                if (serviceData && serviceData.insumosNecesarios) {
                    for (const insumo of serviceData.insumosNecesarios) {
                        await Inventory.findByIdAndUpdate(insumo.inventoryId, {
                            $inc: { cantidadStock: -insumo.cantidadConsumida }
                        });
                    }
                }
            }
        }
        const newSale = new Sale({ clientName, services: serviciosEnriquecidos, metodoPago });
        await newSale.save();
        res.status(201).json({ message: 'Venta registrada', newSale });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/sales/:id', async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'ID de factura inválido' });
        }
        const { clientName, services, metodoPago } = req.body;
        const updatedSale = await Sale.findByIdAndUpdate(
            req.params.id,
            { clientName, services, metodoPago },
            { new: true }
        );
        if (!updatedSale) {
            return res.status(404).json({ error: 'Factura no encontrada' });
        }
        res.json(updatedSale);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ELIMINAR UNA FACTURA INDIVIDUAL + RESTAURAR INVENTARIO
app.delete('/api/sales/:id', async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'ID de factura inválido' });
        }

        const sale = await Sale.findById(req.params.id);
        if (!sale) {
            return res.status(404).json({ error: 'Factura no encontrada' });
        }

        if (sale.services && sale.services.length > 0) {
            for (const item of sale.services) {
                if (!item.serviceId) continue;
                const serviceData = await Service.findById(item.serviceId);
                if (serviceData && serviceData.insumosNecesarios) {
                    for (const insumo of serviceData.insumosNecesarios) {
                        await Inventory.findByIdAndUpdate(insumo.inventoryId, {
                            $inc: { cantidadStock: insumo.cantidadConsumida }
                        });
                    }
                }
            }
        }

        await Sale.findByIdAndDelete(req.params.id);
        res.json({ ok: true, message: 'Factura eliminada correctamente', id: req.params.id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/sales', async (req, res) => {
    try {
        await Sale.deleteMany({});
        res.json({ message: 'Historial de ventas limpiado correctamente' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/closures', async (req, res) => {
    try {
        const cierres = await Closure.find().sort({ fechaCierre: -1 });
        res.json(cierres);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener los cierres' });
    }
});

app.post('/api/closures', async (req, res) => {
    try {
        const nuevoCierre = new Closure(req.body);
        await nuevoCierre.save();
        res.status(201).json(nuevoCierre);
    } catch (err) {
        res.status(500).json({ error: 'Error al guardar el cierre' });
    }
});

app.delete('/api/closures/:id', async (req, res) => {
    try {
        await Closure.findByIdAndDelete(req.params.id);
        res.json({ message: 'Cierre de caja eliminado correctamente' });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar el cierre de caja' });
    }
});

// ==========================================
// 4. RUTAS DE GASTOS QUINCENALES
// ==========================================

app.get('/api/expenses', async (req, res) => {
    try {
        const expenses = await Expense.find().sort({ createdAt: -1 });
        res.json(expenses);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/expenses', async (req, res) => {
    try {
        const newExpense = new Expense(req.body);
        await newExpense.save();
        res.status(201).json(newExpense);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/expenses/:id', async (req, res) => {
    try {
        await Expense.findByIdAndDelete(req.params.id);
        res.json({ message: 'Gasto eliminado correctamente' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 5. DESTINATARIOS FIJOS Y ENVÍO DE REPORTE PDF + WHATSAPP
// ==========================================

app.get('/api/report-recipients', async (req, res) => {
    try {
        const recipients = await ReportRecipient.find().sort({ createdAt: -1 });
        res.json(recipients);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/report-recipients', async (req, res) => {
    try {
        const { tipo, valor } = req.body;
        if (!tipo || !valor || !valor.trim()) {
            return res.status(400).json({ error: 'Indica el tipo y el correo o número de WhatsApp.' });
        }
        const limpio = tipo === 'whatsapp' ? valor.replace(/[^\d]/g, '') : valor.trim().toLowerCase();
        if (!limpio) {
            return res.status(400).json({ error: 'Valor inválido.' });
        }
        const existente = await ReportRecipient.findOne({ tipo, valor: limpio });
        if (existente) {
            return res.status(400).json({ error: 'Ese destinatario ya está guardado.' });
        }
        const nuevo = new ReportRecipient({ tipo, valor: limpio });
        await nuevo.save();
        res.status(201).json(nuevo);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/report-recipients/:id', async (req, res) => {
    try {
        await ReportRecipient.findByIdAndDelete(req.params.id);
        res.json({ message: 'Destinatario eliminado' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

async function enviarCorreoCuadre({ email, subject, summaryText, pdfBase64, pdfFilename }) {
    const mailUser = process.env.SMTP_USER || process.env.GMAIL_USER;
    const mailPass = process.env.SMTP_PASS || process.env.GMAIL_PASS;

    if (!mailUser || !mailPass) {
        return {
            ok: false,
            status: 501,
            error: 'Configura SMTP_USER y SMTP_PASS en tu archivo .env para envío automático/directo por correo.'
        };
    }

    const nodemailer = require('nodemailer');
    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: mailUser, pass: mailPass }
    });

    const attachments = [];
    if (pdfBase64) {
        attachments.push({
            filename: pdfFilename || 'cuadre_quincenal_esther_lashes.pdf',
            content: Buffer.from(pdfBase64, 'base64'),
            contentType: 'application/pdf'
        });
    }

    await transporter.sendMail({
        from: `"Esther Lashes POS" <${mailUser}>`,
        to: email,
        subject: subject || 'Cuadre Quincenal - Esther Lashes',
        text: summaryText,
        attachments
    });

    return { ok: true, message: `Reporte PDF enviado a ${email}` };
}

app.post('/api/reports/send-email', async (req, res) => {
    try {
        const { email, subject, summaryText, pdfBase64, pdfFilename } = req.body;
        if (!email || !summaryText) {
            return res.status(400).json({ error: 'Falta el correo o el resumen del cuadre.' });
        }

        const resultado = await enviarCorreoCuadre({ email, subject, summaryText, pdfBase64, pdfFilename });
        if (!resultado.ok) {
            return res.status(resultado.status || 500).json({ error: resultado.error });
        }
        res.json({ message: resultado.message });
    } catch (err) {
        res.status(500).json({ error: 'No se pudo enviar el correo: ' + err.message });
    }
});

function generarPdfBufferEnServidor(texto) {
    const limpiar = (s) => s
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)')
        .replace(/[^\x20-\x7E]/g, ' ');

    const lineas = texto.split('\n');
    let streamOps = ['BT', '/F1 11 Tf', '45 750 Td', '14 TL'];
    lineas.forEach((linea, idx) => {
        const segura = limpiar(linea);
        if (idx === 0) {
            streamOps.push(`/F1 14 Tf (${segura}) Tj /F1 9 Tf`);
        } else {
            streamOps.push(`T* (${segura}) Tj`);
        }
    });
    streamOps.push('ET');
    const contentStream = streamOps.join('\n');

    const obj1 = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
    const obj2 = '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n';
    const obj3 = '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n';
    const obj4 = `4 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`;
    const obj5 = '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n';

    const header = '%PDF-1.4\n';
    const parts = [header, obj1, obj2, obj3, obj4, obj5];
    let offset = 0;
    const offsets = [];
    parts.forEach((p, i) => {
        if (i > 0) offsets.push(offset);
        offset += p.length;
    });

    let xref = `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
    offsets.forEach(off => {
        xref += `${String(off).padStart(10, '0')} 00000 n \n`;
    });
    const trailer = `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF`;

    return Buffer.from(parts.join('') + xref + trailer, 'utf8');
}

async function enviarWhatsAppCuadre({ telefono, mensaje }) {
    const token = process.env.WHATSAPP_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const templateName = (process.env.WHATSAPP_TEMPLATE_NAME || '').trim();
    const templateLang = (process.env.WHATSAPP_TEMPLATE_LANG || 'es').trim();

    if (!token || !phoneNumberId) {
        return {
            ok: false,
            status: 501,
            error: 'Configura WHATSAPP_TOKEN y WHATSAPP_PHONE_NUMBER_ID en tu archivo .env.'
        };
    }

    const numeroLimpio = String(telefono || '').replace(/[^\d]/g, '');
    if (!numeroLimpio) {
        return { ok: false, status: 400, error: 'Número de WhatsApp inválido.' };
    }

    const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;

    const payload = templateName
        ? {
            messaging_product: 'whatsapp',
            to: numeroLimpio,
            type: 'template',
            template: {
                name: templateName,
                language: { code: templateLang }
            }
        }
        : {
            messaging_product: 'whatsapp',
            to: numeroLimpio,
            type: 'text',
            text: {
                preview_url: false,
                body: mensaje.slice(0, 4096)
            }
        };

    const respuesta = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    });

    const data = await respuesta.json();
    if (!respuesta.ok) {
        return {
            ok: false,
            status: respuesta.status,
            error: data?.error?.message || 'Error al enviar mensaje por WhatsApp Cloud API'
        };
    }

    return { ok: true, message: `WhatsApp enviado a ${numeroLimpio}` };
}

async function construirReporteQuincenal(fechaReferencia = new Date(), diaCorteOverride = null) {
    const dia = diaCorteOverride || fechaReferencia.getDate();
    const esPrimera = dia <= 15;
    const anio = fechaReferencia.getFullYear();
    const mes = fechaReferencia.getMonth();
    const claveCorte = `${anio}-${String(mes + 1).padStart(2, '0')}-d${dia}`;

    const ventas = await Sale.find().sort({ createdAt: -1 });
    const gastos = await Expense.find().sort({ createdAt: -1 });

    let totalIngresos = 0;
    const clientasLineas = [];

    ventas.forEach(v => {
        const f = new Date(v.createdAt);
        if (f.getFullYear() === anio && f.getMonth() === mes) {
            const d = f.getDate();
            if ((esPrimera && d <= 15) || (!esPrimera && d > 15)) {
                const montoVenta = v.services.reduce((acc, s) => acc + (Number(s.precioUnitario) || 0), 0);
                totalIngresos += montoVenta;
                const srvNombres = v.services.map(s => s.nombreServicio).join(', ');
                const fechaCorta = f.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
                clientasLineas.push(`  - [${fechaCorta}] ${v.clientName}: $${montoVenta.toFixed(2)} (${srvNombres})`);
            }
        }
    });

    let totalGastos = 0;
    const gastosLineas = [];
    gastos.forEach(g => {
        const f = new Date(g.createdAt || Date.now());
        if (f.getFullYear() === anio && f.getMonth() === mes) {
            const d = f.getDate();
            if ((esPrimera && d <= 15) || (!esPrimera && d > 15)) {
                const montoG = Number(g.monto) || 0;
                totalGastos += montoG;
                gastosLineas.push(`  - ${g.descripcion}: -$${montoG.toFixed(2)}`);
            }
        }
    });

    const neto = totalIngresos - totalGastos;
    const nombrePeriodo = `${fechaReferencia.toLocaleString('es-ES', { month: 'long', year: 'numeric' })} - ${esPrimera ? '1ra Quincena (Dias 1 al 15)' : '2da Quincena (Dias 16 al 30)'}`;

    const resumen = [
        'ESTHER LASHES - REPORTE AUTOMATICO QUINCENAL',
        `Periodo: ${nombrePeriodo}`,
        '--------------------------------------------------',
        `Monto Total Bruto: $${totalIngresos.toFixed(2)}`,
        `Total Gastos: -$${totalGastos.toFixed(2)}`,
        `Monto Neto (despues de gastos): $${neto.toFixed(2)}`,
        '--------------------------------------------------',
        'Listado de Clientas:',
        ...(clientasLineas.length ? clientasLineas : ['  Sin clientas en este periodo']),
        '--------------------------------------------------',
        'Gastos:',
        ...(gastosLineas.length ? gastosLineas : ['  Sin gastos en este periodo'])
    ].join('\n');

    const pdfBuffer = generarPdfBufferEnServidor(resumen);
    const pdfBase64 = pdfBuffer.toString('base64');

    return { claveCorte, resumen, pdfBase64 };
}

async function ejecutarEnvioQuincenal({ forzarHoy = false } = {}) {
    const ahora = new Date();
    const dia = ahora.getDate();

    if (!forzarHoy && dia !== 15 && dia !== 30) {
        return { ejecutado: false, motivo: 'Hoy no es día 15 ni 30.' };
    }

    const diaCorte = forzarHoy && dia !== 15 && dia !== 30 ? 15 : dia;
    const { claveCorte, resumen, pdfBase64 } = await construirReporteQuincenal(ahora, diaCorte);
    const claveRegistro = forzarHoy ? `${claveCorte}-test-${Date.now()}` : claveCorte;

    const filtroDestinatarios = forzarHoy
        ? {}
        : { ultimoEnvioClave: { $ne: claveCorte } };

    const destinatarios = await ReportRecipient.find(filtroDestinatarios);
    const resultados = [];

    for (const dest of destinatarios) {
        if (dest.tipo === 'email') {
            const envio = await enviarCorreoCuadre({
                email: dest.valor,
                subject: `Reporte PDF Quincenal (${claveCorte}) - Esther Lashes`,
                summaryText: resumen,
                pdfBase64,
                pdfFilename: `reporte_quincenal_${claveCorte}.pdf`
            });
            resultados.push({ tipo: 'email', valor: dest.valor, ...envio });
            if (envio.ok && !forzarHoy) {
                dest.ultimoEnvioClave = claveRegistro;
                await dest.save();
            }
        } else if (dest.tipo === 'whatsapp') {
            const envioWa = await enviarWhatsAppCuadre({
                telefono: dest.valor,
                mensaje: resumen
            });
            resultados.push({ tipo: 'whatsapp', valor: dest.valor, ...envioWa });
            if (envioWa.ok && !forzarHoy) {
                dest.ultimoEnvioClave = claveRegistro;
                await dest.save();
            }
        }
    }

    return { ejecutado: true, claveCorte, resultados };
}

async function verificarEnvioAutomaticoQuincena() {
    try {
        await ejecutarEnvioQuincenal({ forzarHoy: false });
    } catch (err) {
        console.error('Error en envío automático de quincena:', err.message);
    }
}

app.post('/api/reports/test-quincena', async (req, res) => {
    try {
        const resultado = await ejecutarEnvioQuincenal({ forzarHoy: true });
        res.json(resultado);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

setInterval(verificarEnvioAutomaticoQuincena, 60 * 60 * 1000);
setTimeout(verificarEnvioAutomaticoQuincena, 10000);

app.use(express.static('public'));

const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor corriendo en el puerto ${PORT}`);
});