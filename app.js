require("dotenv").config()
const { Markup, Telegraf, session } = require("telegraf")
const express = require("express")
const mongoose = require("mongoose")
const { User, Product, Order } = require("./database")

const BOT_TOKEN = process.env.BOT_TOKEN
const MONGODB_URI = process.env.MONGODB_URI
const ADMIN_ID = Number(process.env.ADMIN_ID || 7477737647)
const PORT = process.env.PORT || 3000
const DOMAIN = (process.env.WEBHOOK_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\/+$/, "")

if (!BOT_TOKEN || !MONGODB_URI || !DOMAIN) {
    console.error("BOT_TOKEN, MONGODB_URI و WEBHOOK_DOMAIN باید تنظیم باشن")
    process.exit(1)
}

const bot = new Telegraf(BOT_TOKEN)

bot.use(session({
    getSessionKey: (ctx) => {
        if (!ctx.from || !ctx.chat) return undefined
        return `${ctx.from.id}:${ctx.chat.id}`
    },
    defaultSession: () => ({})
}))

bot.use(async (ctx, next) => {

    const user = await User.findOne({
        telegramId: ctx.from.id
    })

    if (user?.banned) {
        if (ctx.callbackQuery) {
            return ctx.answerCbQuery(
                "شما اجازه استفاده از ربات را ندارید.",
                { show_alert: true }
            )
        }

        return ctx.reply("شما اجازه استفاده از ربات را ندارید")
    }

    return next()
})

bot.catch((err, ctx) => {
    console.error("Bot error در", ctx.updateType, err)
})

bot.command("start", async (ctx) => {
    const name = ctx.from.username
    if (ctx.from.is_bot) {
        return ctx.reply("ربات ها اجازه ثبت نام ندارند")
    }
            if (!name) {
    return ctx.reply("لطفا اگر یوزر نیم ندارید برای خود آنرا ست کنید زیرا برای ثبت سفارش به آن نیاز دارید، اکانت شما ثبت نشد")
}
    const isThere = await User.findOne({ telegramId: ctx.from.id })
    if (!isThere) {
        await new User({
            telegramId: ctx.from.id || ctx.from.first_name,
            name,
            banned: false
        }).save()

        return ctx.reply(`اکانت شما ساخته شد ${ctx.from.first_name}`)
    }
    return ctx.reply(`شما اکانت دارید ${isThere.name}`)
})
bot.command("users", async (ctx) => {
    const users = await User.find({})

    const memberNum = users.length

    ctx.reply(`تعداد کاربران: ${memberNum}`)
})
bot.command("send", async (ctx) => {
    const message = ctx.message.text.split(" ").slice(1).join(" ")
    const user = await User.findOne({ telegramId: ctx.from.id })
       if (!user || !user.admin) {
        return ctx.reply("شما اجازه دسترسی به این بخش را ندارید")
    }
    if (!message) {
        return ctx.reply("متن پیام را وارد کنید")
    }

    await ctx.telegram.sendMessage(
        "@naizProgram",
        message,
        Markup.inlineKeyboard([
            [
                Markup.button.url(
                    "ثبت سفارش",
                    "https://t.me/IraniBotShop_bot"
                )
            ]
        ])
    )

    return ctx.reply("پیام با موفقیت ارسال شد")
})
bot.command("ban",async(ctx)=>{
    const user = await User.findOne({telegramId : ctx.from.id})
    if (!user || !user.admin) {
        return ctx.reply("شما ادمین نیستید")
    }
        const targetId = Number(ctx.message.text.split(" ")[1])

    if(!targetId){
        return ctx.reply("فرد مورد نظر پیدا نشد")
    }
    const target = await User.findOne({ telegramId: targetId })
    
    target.banned = true 
    await target.save()
    ctx.reply("این فرد با موفقیت بن شد")
    ctx.telegram.sendMessage(targetId , "شما توسط ادمین های ما بن شدید")
})

bot.command("addAdmin", async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) {
        return ctx.reply("شما مدیر نیستید")
    }
    const targetId = Number(ctx.message.text.split(" ")[1])
    const target = await User.findOne({ telegramId: targetId })
    if (!target) {
        return ctx.reply("کاربری با این آیدی پیدا نشد")
    }
    target.admin = true
    await target.save()
    return ctx.reply("با موفقیت ذخیره شد")
})

bot.command("addProduct", async (ctx) => {
    const user = await User.findOne({ telegramId: ctx.from.id })
    if (!user || !user.admin) {
        return ctx.reply("شما مدیر نیستید")
    }
    ctx.session.step = "productName"
    return ctx.reply("نام محصول را وارد کنید : ")
})

bot.command("panel", async (ctx) => {
    await ctx.reply("به پنل کاربری خوش آمدید ", Markup.inlineKeyboard([
        [Markup.button.callback("مشاهده محصولات 🛒", "products")],
        [Markup.button.callback("سفارش های من 📋", `myorde_${ctx.from.id}`)]
    ]))
})

bot.command("customers", async (ctx) => {
    const user = await User.findOne({ telegramId: ctx.from.id })

    if (!user || !user.admin) {
        return ctx.reply("شما اجازه دسترسی به این بخش را ندارید")
    }

    const customers = await User.find({})

    const result = await Promise.all(customers.map(async (customer) => {
        const orders = await Order.find({ user: customer._id })
            .populate("items.product", "name price")

        if (orders.length === 0) return null

        const orderDetails = orders
            .filter(order => order.status !== "پایان یافته")
            .map(order => {
                const products = order.items.map(item =>
                    `${item.product?.name || "محصول حذف‌شده"}`
                )

                return `🆔 شناسه سفارش: ${order._id}
📦 محصولات:
${products.join("\n")}
📌 وضعیت: ${order.status}`
            })

        if (orderDetails.length === 0) return null

        return `👤 نام: ${customer.name}
🆔 شناسه تلگرام: ${customer.telegramId}

${orderDetails.join("\n\n")}`
    }))

    const finalResult = result.filter(Boolean)

    if (finalResult.length === 0) {
        return ctx.reply("هیچ سفارش فعالی وجود ندارد")
    }

    return ctx.reply(finalResult.join("\n\n"))
})
bot.command("end",async(ctx)=>{
const targetId = ctx.message.text.split(" ")[1]
    const target = await Order.findOne({ _id: targetId })
    ctx.reply("از پایان یافتن این سفارش مطمئن هستید؟",Markup.inlineKeyboard([
        [
            Markup.button.callback("بله",`yes_${target._id}`)
        ],
        [
            Markup.button.callback("خیر","no")
        ]
    ]))    
})
bot.action(/^yes_(.+)$/, async (ctx) => {
    await ctx.answerCbQuery()

    const order = await Order.findById(ctx.match[1])

    if (!order) {
        return ctx.reply("سفارش پیدا نشد")
    }

    const user = await User.findById(order.user)

    if (!user) {
        return ctx.reply("کاربر این سفارش پیدا نشد")
    }

    order.status = "پایان یافته"
    await order.save()

    await ctx.telegram.sendMessage(
        user.telegramId,
        "پروژه شما با موفقیت به اتمام رسید"
    )

    return ctx.reply("سفارش با موفقیت پایان یافت")
})
bot.action("no",async(ctx)=>{
    ctx.answerCbQuery("لغو شد")
})
bot.on("text", async (ctx) => {
      console.log("TEXT RECEIVED:", ctx.message.text)
    console.log("CURRENT STEP:", ctx.session.step)
    const step = ctx.session.step
    const text = ctx.message.text

    if (step === "productName") {
        ctx.session.productName = text
        ctx.session.step = "price"
        return ctx.reply("قیمت محصول را وارد کنید")
    }

    if (step === "price") {
        const price = Number(text)
        if (price < 0 || !Number.isFinite(price)) {
            return ctx.reply("قیمت نامعتبر است قیمت را دوباره وارد کنید")
        }
        ctx.session.price = price
        ctx.session.step = "quantity"
        return ctx.reply("مقدار محصول را وارد کنید")
    }

    if (step === "quantity") {
        const quantity = Number(text)
        if (quantity < 0 || !Number.isFinite(quantity)) {
            return ctx.reply("مقدار نامعتبر است، دوباره وارد کنید")
        }
        const product = new Product({
            name: ctx.session.productName,
            price: ctx.session.price,
            quantity,
            status: "پروژه در حال بررسی........."
        })
        await product.save()
        ctx.session.step = null
        return ctx.reply("محصول ذخیره شد ✅")
    }
    if (step === "projectDescription") {

    const boughts = await Product.findById(ctx.session.productId)
    const user = await User.findOne({ telegramId: ctx.from.id })

    if (!boughts || !user) {
        ctx.session.step = null
        return ctx.reply("مشکلی پیش اومد، دوباره از پنل سفارش بده")
    }

    const existingOrder = await Order.findOne({
        user: user._id,
        status: "در انتظار تایید"
    })

    if (existingOrder) {
        ctx.session.step = null
        return ctx.reply("شما یک سفارش در حال بررسی دارید.")
    }

    const order = new Order({
        items: [{
            product: boughts._id,
            price: boughts.price,
            quantity: 1
        }],
        user: user._id,
        totalPrice: boughts.price,
        status: "در انتظار تایید",
        projectDescription: text
    })

    await order.save()

    ctx.session.step = null

    await ctx.reply("پروژه ثبت شد ✅\nپس از تایید شدن پروژه ارتباط با ما برقرار خواهد شد")

    await ctx.telegram.sendMessage(
        ADMIN_ID,
        `یک سفارش ${boughts.name}
تشریح پروژه: ${text}
نام مشتری: ${user.name}
آیدی تلگرام: ${user.telegramId}`,
        Markup.inlineKeyboard([
            [Markup.button.callback("تایید سفارش", `accept_${order._id}`)],
            [Markup.button.callback("لغو سفارش", `delete_${order._id}`)]
        ])
    )

    return
}

    
    

    if (step === "delete") {
        const orderId = text.trim()
        if (!mongoose.isValidObjectId(orderId)) {
            return ctx.reply("شناسه نامعتبر است")
        }
        const order = await Order.findById(orderId).populate("user")
        if (!order || !order.user) {
            return ctx.reply("سفارش پیدا نشد")
        }
        if (order.user.telegramId !== ctx.from.id && ctx.from.id !== ADMIN_ID) {
            return ctx.reply("سفارش پیدا نشد")
        }

        await ctx.telegram.sendMessage(
            ADMIN_ID,
            `👤 مشتری: ${order.user.name}
📦 سفارش: ${order._id}
📝 توضیحات پروژه: ${order.projectDescription || "ثبت نشده"}
💰 مبلغ: ${order.totalPrice}
📌 وضعیت قبلی: ${order.status}`
        )

        await Order.deleteOne({ _id: orderId })
        ctx.session = {}
        return ctx.reply("سفارش با موفقیت حذف شد")
    }
    if (!step) return
})

bot.action("products", async (ctx) => {
    await ctx.answerCbQuery()
    const products = await Product.find()
    if (products.length === 0) {
        return ctx.reply("فعلاً محصولی وجود ندارد")
    }
    const names = products.map(e => e.name)
    const button = products.map(e =>
        [Markup.button.callback(e.name, `product_${e._id}`)]
    )
    return ctx.reply(names.join("\n"), Markup.inlineKeyboard(button))
})

bot.action(/^product_(.+)$/, async (ctx) => {
    await ctx.answerCbQuery()
    const product = await Product.findById(ctx.match[1])
    if (!product) {
        return ctx.reply("این محصول وجود ندارد")
    }
    return ctx.reply(
        `نام محصول : ${product.name}\n\n قیمت محصول : ${product.price}-توافقی`,
        Markup.inlineKeyboard([
            [Markup.button.callback("ثبت سفارش", `bought_${product._id}`)]
        ])
    )
})

bot.action(/^bought_(.+)$/, async (ctx) => {
    await ctx.answerCbQuery()
    const boughts = await Product.findById(ctx.match[1])
    const user = await User.findOne({ telegramId: ctx.from.id })
    const orders = await Order.findOne({name: ctx.from.username})

    if (!user) {
        return ctx.reply("شما ثبت نام نکردید")
    }
    if (!boughts) {
        return ctx.reply("این محصول وجود ندارد")
    }


    user.cart.push({ product: boughts._id })
    await user.save()
    ctx.session.step = "projectDescription"
    ctx.session.productId = boughts._id.toString()
    return ctx.reply("لطفا توضیحات پروژه را ارسال کنید")
})

bot.action(/^accept_(.+)$/, async (ctx) => {
    if (ctx.from.id !== ADMIN_ID) {
        return ctx.answerCbQuery("فقط ادمین", { show_alert: true })
    }
    await ctx.answerCbQuery()

    const order = await Order.findById(ctx.match[1]).populate("user")
    if (!order || !order.user) {
        return ctx.reply("سفارش پیدا نشد")
    }
    const adminUsers = await User.find({ admin: true })
    const admins = adminUsers.map(e => e.name).join(", ")

    order.status = "تایید شده"
    await order.save()

    await ctx.telegram.sendMessage(
        order.user.telegramId,
        `پروژه شما تایید گردید و توسط ادمین های ما با شما ارتباط برقرار خواهد شد\n آیدی ادمین هایمان ${admins}`
    )
    return ctx.reply("تایید شد")
})

bot.action(/^myorde_(.+)$/, async (ctx) => {
    await ctx.answerCbQuery()
    const user = await User.findOne({ telegramId: ctx.from.id })
    if (!user) {
        return ctx.reply("حساب کاربری پیدا نشد.")
    }

    const orders = await Order.find({ user: user._id })
        .populate("items.product", "name")

    if (orders.length === 0) {
        return ctx.reply("شما هنوز سفارشی ثبت نکرده‌اید.")
    }

    const result = orders.map((order, index) => {
        const products = order.items.map(item =>
            `${item.product?.name || "محصول حذف‌شده"} `
        )
        return `📦 سفارش شماره ${index + 1}

🛍 محصولات:
${products.join("\n")}


📌 وضعیت سفارش: ${order.status}

🆔 شناسه محصول : ${order._id}
`
    })

    return ctx.reply(
        `سفارش‌های شما:\n\n${result.join("\n\n━━━━━━━━━━━━\n\n")}`,
        Markup.inlineKeyboard([
            [Markup.button.callback("لغو یکی از سفارش ها ", "delete")]
        ])
    )
})

bot.action("delete", async (ctx) => {
    await ctx.answerCbQuery()
    ctx.session.step = "delete"
    return ctx.reply("شناسه سفارش را وارد کنید")
})

async function main() {
    await mongoose.connect(MONGODB_URI)
    console.log("MongoDB connected")

    const app = express()
    const hookPath = `/telegraf/${bot.secretPathComponent()}`

    app.get("/", (req, res) => res.send("ok")) 
    app.use(bot.webhookCallback(hookPath))
    app.listen(PORT, () => console.log("listening on", PORT))

    await bot.telegram.setWebhook(`https://${DOMAIN}${hookPath}`)
    console.log("webhook set:", `https://${DOMAIN}/telegraf/...`)
}

main().catch((err) => {
    console.error("خطا در راه‌اندازی:", err)
    process.exit(1)
})

const shutdown = async () => {
    await mongoose.connection.close()
    process.exit(0)
}
process.once("SIGINT", shutdown)
process.once("SIGTERM", shutdown)
