"""Noctua launcher bot: /start opens the Mini App and sets the menu button."""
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
    rows = [[InlineKeyboardButton(text="🦉 Open Noctua", web_app=WebAppInfo(url=APP_URL))]]
    if CHANNEL_URL:
        rows.append([InlineKeyboardButton(text="📣 Free channel", url=CHANNEL_URL)])
    await m.answer(
        "Hi! I'm Nyx 🦉\n\nI watch Bitcoin liquidations, order books and funding 24/7 "
        "and log every call — hits and misses.\n\nOpen the app for the Nest Index, "
        "the call record and Owl Run.\n\nEducation and entertainment only, not financial advice.",
        reply_markup=InlineKeyboardMarkup(inline_keyboard=rows),
    )


async def main() -> None:
    logging.basicConfig(level=logging.INFO)
    bot = Bot(TOKEN)
    await bot.set_chat_menu_button(menu_button=MenuButtonWebApp(text="Noctua", web_app=WebAppInfo(url=APP_URL)))
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
