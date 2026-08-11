async function sendMessage() {
    const inputEl = document.getElementById('user-input');
    const sendBtn = document.getElementById('send-btn');
    const chatHistoryEl = document.getElementById('chat-history');
    const text = inputEl.value.trim();

    if (!text) return;

    // 1. إضافة رسالة المستخدم للشاشة والذاكرة
    chatContext.push({ role: "user", content: text });
    chatHistoryEl.innerHTML += `
        <div class="message user-msg">
            <div class="avatar">أنت</div>
            <div class="content">${text}</div>
        </div>`;
    
    inputEl.value = '';
    sendBtn.disabled = true;
    chatHistoryEl.scrollTop = chatHistoryEl.scrollHeight;

    // إنشاء فقاعة لرد الذكاء الاصطناعي
    const botMessageId = "bot-msg-" + Date.now();
    chatHistoryEl.innerHTML += `
        <div class="message bot-msg">
            <div class="avatar">M</div>
            <div class="content" id="${botMessageId}">جاري التفكير...</div>
        </div>`;
    const botContentEl = document.getElementById(botMessageId);

    // 2. فحص ما إذا كان المستخدم يطلب صورة
    const imageKeywords = ["ارسم", "صورة", "ولد صورة", "تصميم", "draw", "image", "generate image"];
    const isImageRequest = imageKeywords.some(keyword => text.toLowerCase().includes(keyword));

    if (isImageRequest) {
        // --- مسار توليد الصور (DALL-E 3) ---
        botContentEl.innerHTML = "🎨 جاري رسم وتوليد الصورة بواسطة DALL-E 3، يرجى الانتظار القليل من الثواني...";

        try {
            const response = await fetch('http://localhost:8000/generate-image', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prompt: text })
            });

            const data = await response.json();

            if (response.ok && data.image_url) {
                // عرض الصورة داخل المحادثة مع زر للتنزيل
                botContentEl.innerHTML = `
                    <p>تم توليد الصورة بنجاح بناءً على طلبك:</p>
                    <img src="${data.image_url}" alt="Generated Image" style="max-width: 100%; border-radius: 8px; margin-top: 10px; border: 1px solid var(--border-color);">
                    <br>
                    <a href="${data.image_url}" target="_blank" style="color: var(--primary-blue); text-decoration: underline; font-size: 14px; display: inline-block; margin-top: 8px;">فتح الصورة بالحجم الكامل ↗</a>
                `;
                chatContext.push({ role: "assistant", content: `[تم عرض صورة ناتجة بناءً على الوصف: ${text}]` });
            } else {
                botContentEl.innerHTML = "<span style='color:red;'>عذراً، تعذر توليد الصورة. تأكد من أن حساب OpenAI يمتلك رصيداً أو مفعّلاً لخيار DALL-E 3.</span>";
            }
        } catch (error) {
            botContentEl.innerHTML = "<span style='color:red;'>حدث خطأ في الاتصال بسيرفر الصور.</span>";
        } finally {
            sendBtn.disabled = false;
            chatHistoryEl.scrollTop = chatHistoryEl.scrollHeight;
        }

    } else {
        // --- المسار الطبيعي للدردشة النصية (Streaming Chat) ---
        botContentEl.innerHTML = "";
        let fullBotResponse = "";

        try {
            const response = await fetch('http://localhost:8000/chat/stream', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: chatContext })
            });

            const reader = response.body.getReader();
            const decoder = new TextDecoder("utf-8");

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                
                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n');

                for (let line of lines) {
                    if (line.startsWith('data: ')) {
                        const dataStr = line.replace('data: ', '').trim();
                        if (dataStr === '[DONE]') break;
                        if (!dataStr) continue;

                        const parsed = JSON.parse(dataStr);
                        if (parsed.text) {
                            fullBotResponse += parsed.text;
                            botContentEl.innerHTML = fullBotResponse.replace(/\n/g, '<br>');
                            chatHistoryEl.scrollTop = chatHistoryEl.scrollHeight;
                        }
                    }
                }
            }

            chatContext.push({ role: "assistant", content: fullBotResponse });

        } catch (error) {
            botContentEl.innerHTML = "<span style='color:red;'>عذراً، حدث خطأ في الاتصال بالسيرفر.</span>";
        } finally {
            sendBtn.disabled = false;
            inputEl.focus();
        }
    }
}
