bot.use(async (ctx, next) => {
    if (!ctx.from) return

    const user = await User.findOne({
        telegramId: ctx.from.id
    })

    console.log("BAN CHECK:", {
        telegramId: ctx.from.id,
        userFound: Boolean(user),
        banned: user?.banned
    })

    if (user?.banned === true) {
        if (ctx.callbackQuery) {
            return ctx.answerCbQuery(
                "شما اجازه استفاده از ربات را ندارید",
                { show_alert: true }
            )
        }

        return ctx.reply("شما اجازه استفاده از ربات را ندارید")
    }

    return next()
})
