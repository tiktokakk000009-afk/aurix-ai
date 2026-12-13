"""Aurix AI launcher bot (@AItrade_aurix_bot).

/start greets the user and gives a button that opens the Mini App (APP_URL);
on launch the bot also sets the chat menu button "Open Aurix AI".
Trader ID notifications are sent by the Cloudflare Worker (worker/aurix-claims.js),
not by this script, so both can run at the same time.
"""
import asyncio
import logging
import os

from aiogram import Bot, Dispatcher
from aiogram.filters import Command, CommandStart
from aiogram.types import (InlineKeyboardButton, InlineKeyboardMarkup,
                           MenuButtonWebApp, Message, WebAppInfo)


def load_env(path: str = ".env") -> None:
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())


load_env()
TOKEN = os.environ["BOT_TOKEN"]
APP_URL = os.environ.get("APP_URL") or "https://bg1.site/"
CHANNEL_URL = os.environ.get("CHANNEL_URL", "")
ADMIN_CHAT_ID = os.environ.get("ADMIN_CHAT_ID", "")

dp = Dispatcher()


def app_keyboard() -> InlineKeyboardMarkup:
    rows = [[InlineKeyboardButton(text="💎 Open Aurix AI", web_app=WebAppInfo(url=APP_URL))]]
    if CHANNEL_URL:
        rows.append([InlineKeyboardButton(text="📣 Signals channel", url=CHANNEL_URL)])
    return InlineKeyboardMarkup(inline_keyboard=rows)


@dp.message(CommandStart())
async def start(m: Message) -> None:
    await m.answer(
        "Hi! I'm Aurix AI 💎\n\n"
        "• Try a practice trade in the simulator\n"
        "• Pick a level — Starter $120 / Pro $250 / Elite $500 — and see your WELCOME50 bonus\n"
        "• After your deposit, send your Trader ID to unlock Aurix VIP signals\n\n"
        "Tap the button below to open the app.\n\n"
        "18+ · Trading involves risk of loss · Not financial advice · Contains partner links.",
        reply_markup=app_keyboard(),
    )
    if ADMIN_CHAT_ID and str(m.chat.id) == ADMIN_CHAT_ID:
        await m.answer("✅ Admin chat recognised — new Trader ID requests will arrive here.")


@dp.message(Command("id"))
async def my_id(m: Message) -> None:
    await m.answer(f"Your chat ID: {m.chat.id}")


async def main() -> None:
    logging.basicConfig(level=logging.INFO)
    bot = Bot(TOKEN)
    await bot.set_chat_menu_button(
        menu_button=MenuButtonWebApp(text="Open Aurix AI", web_app=WebAppInfo(url=APP_URL)))
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
