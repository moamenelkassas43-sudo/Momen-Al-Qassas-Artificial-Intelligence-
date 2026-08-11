from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from openai import AsyncOpenAI
import json

app = FastAPI(title="MOUMEN AI API")

# السماح للواجهة الأمامية بالتواصل مع الخادم
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ⚠️ ضع مفتاح OpenAI الخاص بك هنا
OPENAI_API_KEY = "sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
client = AsyncOpenAI(api_key=OPENAI_API_KEY)

# نموذج البيانات المستقبلة من المستخدم
class Message(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: list[Message]

@app.post("/chat/stream")
async def chat_stream(request: ChatRequest):
    """
    نقطة اتصال (Endpoint) تقوم بإرجاع النص كلمة بكلمة (Streaming)
    """
    # إضافة تعليمات النظام الأساسية لشخصية "مؤمن"
    system_prompt = {"role": "system", "content": "أنت مساعد ذكي ومحترف اسمك 'مؤمن' (MOUMEN). أنت مصمم لمساعدة المستخدمين في كافة المجالات بأسلوب مهذب، دقيق، ومباشر. تحدث باللغة العربية بشكل افتراضي إلا إذا طُلب منك غير ذلك."}
    
    messages = [system_prompt] + [msg.dict() for msg in request.messages]

    async def generate_responses():
        try:
            stream = await client.chat.completions.create(
                model="gpt-4o-mini", # يمكنك تغييره إلى gpt-4o
                messages=messages,
                stream=True,
            )
            async for chunk in stream:
                if chunk.choices and chunk.choices[0].delta.content:
                    content = chunk.choices[0].delta.content
                    # نرسل البيانات بصيغة Server-Sent Events (SSE)
                    yield f"data: {json.dumps({'text': content})}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(generate_responses(), media_type="text/event-stream")

# لتشغيل السيرفر:
# uvicorn main:app --reload
from pydantic import BaseModel

# نموذج استقبال طلب توليد الصورة
class ImageRequest(BaseModel):
    prompt: str

@app.post("/generate-image")
async def generate_image(request: ImageRequest):
    """
    نقطة اتصال لتوليد الصور باستخدام DALL-E 3
    """
    try:
        response = await client.images.generate(
            model="dall-e-3",
            prompt=request.prompt,
            size="1024x1024",
            quality="standard",
            n=1,
        )
        # إرجاع رابط الصورة
        image_url = response.data[0].url
        return {"image_url": image_url}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
