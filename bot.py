"""Aurix AI launcher bot: /start opens the Mini App and sets the menu button."""
import asyncio
import logging
import os

from aiogram import Bot, Dispatcher
from aiogram.filters import CommandStart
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
APP_URL = os.environ["APP_URL"]          # https URL where index.html is hosted
CHANNEL_URL = os.environ.get("CHANNEL_URL", "")

dp = Dispatcher()


@dp.message(CommandStart())
async def start(m: Message) -> None:
    rows = [[InlineKeyboardButton(text="💎 Open Aurix AI", web_app=WebAppInfo(url=APP_URL))]]
    if CHANNEL_URL:
        rows.append([InlineKeyboardButton(text="📣 Signals channel", url=CHANNEL_URL)])
    await m.answer(
        "Hi! I'm Aurix AI 💎\n\nI read currency pairs and OTC assets 24/7 on stream "
        "and log every signal — wins and losses.\n\nOpen the app for the signal log, "
        "the $50,000 demo, the bonus code and Aurix Run.\n\n"
        "18+ · Not financial advice · Contains partner links.",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=rows),
    )


async def main() -> None:
    logging.basicConfig(level=logging.INFO)
    bot = Bot(TOKEN)
    await bot.set_chat_menu_button(menu_button=MenuButtonWebApp(text="Aurix AI", web_app=WebAppInfo(url=APP_URL)))
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
