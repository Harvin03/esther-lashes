require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(express.json());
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
        const { clientName, services, metodoPago } = req.body;
        const updatedSale = await Sale.findByIdAndUpdate(
            req.params.id, 
            { clientName, services, metodoPago }, 
            { new: true }
        );
        res.json(updatedSale);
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
// 5. ENVÍO DE CUADRE QUINCENAL POR CORREO
// ==========================================

app.post('/api/reports/send-email', async (req, res) => {
    try {
        const { email, subject, summaryText } = req.body;
        if (!email || !summaryText) {
            return res.status(400).json({ error: 'Falta el correo o el resumen del cuadre.' });
        }

        const mailUser = process.env.SMTP_USER || process.env.GMAIL_USER;
        const mailPass = process.env.SMTP_PASS || process.env.GMAIL_PASS;

        if (!mailUser || !mailPass) {
            return res.status(501).json({
                error: 'Configura SMTP_USER y SMTP_PASS en tu archivo .env para envío directo desde el servidor. Mientras tanto puedes descargar el PDF o enviarlo por WhatsApp.'
            });
        }

        const nodemailer = require('nodemailer');
        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: { user: mailUser, pass: mailPass }
        });

        await transporter.sendMail({
            from: `"Esther Lashes POS" <${mailUser}>`,
            to: email,
            subject: subject || 'Cuadre Quincenal - Esther Lashes',
            text: summaryText
        });

        res.json({ message: 'Correo enviado correctamente.' });
    } catch (err) {
        res.status(500).json({ error: 'No se pudo enviar el correo: ' + err.message });
    }
});

app.use(express.static('public'));

const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor corriendo en el puerto ${PORT}`);
});