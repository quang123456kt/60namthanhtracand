import React, { useMemo, useState } from 'react';
import { MessageSquare, Send, ShieldCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FAQ_DATA } from '../data/faq';
import { LEGAL_LIBRARY_DATA } from '../data/legalLibrary';
import { FaqItem, LegalStatus } from '../types';
import { findStructuredLegalAnswer } from '../utils/faqAssistant';
import { getLegalStatusBadgeStyle } from '../utils/legalLibraryLogic';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  structured?: {
    legalBasisName: string;
    documentNumber: string;
    appliedArticles: string;
    legalStatusLabel: LegalStatus;
    officialUrl: string;
    lastVerifiedDate: string;
  };
  isFallback?: boolean;
  relatedRoute?: string;
  relatedRouteLabel?: string;
}

const TOPICS: FaqItem['topic'][] = [
  'Lịch sử 60 năm',
  'Tài liệu tham khảo',
  'Phân biệt khiếu nại & tố cáo',
  'Hướng dẫn thực hiện',
  'Tra cứu hồ sơ mẫu',
  'Giới thiệu sáng kiến',
  'Câu hỏi thường gặp',
];

export const ChatbotWidget: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<FaqItem['topic'] | 'Tất cả'>('Tất cả');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Xin chào! Tôi là TRỢ LÝ THANH TRA SỐ (tra cứu cục bộ không gửi dữ liệu ra ngoài). Mọi hướng dẫn pháp lý đều hiển thị đầy đủ 7 trường thông tin chuẩn hóa; nếu chưa đủ cơ sở đối chiếu văn bản gốc, tôi sẽ từ chối trả lời thay vì suy đoán.',
    },
  ]);

  const suggestedQuestions = useMemo(() => {
    const list =
      selectedTopic === 'Tất cả' ? FAQ_DATA : FAQ_DATA.filter((f) => f.topic === selectedTopic);
    return list.slice(0, 4);
  }, [selectedTopic]);

  const answerQuery = (queryText: string) => {
    const q = queryText.trim();
    if (!q) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: q,
    };

    const result = findStructuredLegalAnswer(q, FAQ_DATA, LEGAL_LIBRARY_DATA);

    const botMsg: ChatMessage = result.matched
      ? {
          id: `b-${Date.now()}`,
          sender: 'bot',
          text: result.answer,
          structured: {
            legalBasisName: result.legalBasisName!,
            documentNumber: result.documentNumber!,
            appliedArticles: result.appliedArticles!,
            legalStatusLabel: result.legalStatusLabel!,
            officialUrl: result.officialUrl!,
            lastVerifiedDate: result.lastVerifiedDate!,
          },
          relatedRoute: result.relatedRoute,
          relatedRouteLabel: result.relatedRouteLabel,
        }
      : {
          id: `b-${Date.now()}`,
          sender: 'bot',
          text: result.answer,
          isFallback: true,
        };

    setMessages((prev) => [...prev, userMsg, botMsg]);
    setInput('');
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 no-print">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Mở Trợ lý Thanh tra số"
          className="inline-flex items-center gap-2.5 rounded-full bg-[#124734] px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-[#0c3325] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#124734]"
        >
          <MessageSquare className="h-5 w-5 text-[#F6DE86]" />
          <span className="hidden sm:inline whitespace-nowrap">TRỢ LÝ THANH TRA SỐ</span>
        </button>
      ) : (
        <div
          className="flex h-[560px] max-h-[84vh] w-[calc(100vw-2rem)] sm:w-[430px] flex-col rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 shadow-2xl overflow-hidden"
          role="dialog"
          aria-label="Hộp thoại Trợ lý Thanh tra số"
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-[#124734] px-4 py-3 text-white">
            <div>
              <h2 className="text-sm font-bold tracking-wide flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#F6DE86]" />
                TRỢ LÝ THANH TRA SỐ
              </h2>
              <p className="text-[11px] text-emerald-100/85">
                Cấu trúc 7 trường pháp lý (đến 17/12/2026) · Không suy đoán
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Thu gọn Trợ lý Thanh tra số"
              className="rounded-lg p-1.5 text-emerald-100 hover:bg-white/10 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Topic filter chips */}
          <div className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 px-3 py-2 flex gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setSelectedTopic('Tất cả')}
              className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedTopic === 'Tất cả'
                  ? 'bg-[#124734] text-white'
                  : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700'
              }`}
            >
              Tất cả ({FAQ_DATA.length})
            </button>
            {TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedTopic(t)}
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedTopic === t
                    ? 'bg-[#124734] text-white'
                    : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Chat messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-stone-50/40 dark:bg-stone-950/40">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[94%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-[#124734] text-white'
                      : m.isFallback
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 border border-amber-300 dark:border-amber-800'
                      : 'bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-100 border border-stone-200 dark:border-stone-700'
                  }`}
                >
                  {m.structured ? (
                    <div className="space-y-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#124734] dark:text-emerald-400">
                          1. Nội dung trả lời
                        </p>
                        <p className="mt-0.5 text-xs sm:text-[13px] text-stone-900 dark:text-stone-100">
                          {m.text}
                        </p>
                      </div>

                      <dl className="rounded-lg bg-stone-50 dark:bg-stone-900/80 border border-stone-200 dark:border-stone-700 p-2.5 space-y-1.5 text-[11px]">
                        <div>
                          <dt className="font-semibold text-stone-500">2. Căn cứ pháp lý:</dt>
                          <dd className="text-stone-800 dark:text-stone-200">{m.structured.legalBasisName}</dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-stone-500">3. Số hiệu văn bản:</dt>
                          <dd className="font-mono font-bold text-[#800000] dark:text-amber-300">
                            {m.structured.documentNumber}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-stone-500">4. Điều, khoản, điểm áp dụng:</dt>
                          <dd className="text-stone-800 dark:text-stone-200">{m.structured.appliedArticles}</dd>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <dt className="font-semibold text-stone-500">5. Tình trạng hiệu lực:</dt>
                          <dd>
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                getLegalStatusBadgeStyle(m.structured.legalStatusLabel).bg
                              } ${getLegalStatusBadgeStyle(m.structured.legalStatusLabel).text} ${
                                getLegalStatusBadgeStyle(m.structured.legalStatusLabel).border
                              }`}
                            >
                              {m.structured.legalStatusLabel}
                            </span>
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-stone-500">6. Đường dẫn văn bản gốc:</dt>
                          <dd>
                            <a
                              href={m.structured.officialUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#124734] dark:text-emerald-400 underline break-all"
                            >
                              {m.structured.officialUrl}
                            </a>
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold text-stone-500">7. Ngày cập nhật gần nhất:</dt>
                          <dd className="font-mono text-stone-700 dark:text-stone-300">
                            {m.structured.lastVerifiedDate}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  ) : (
                    <p>{m.text}</p>
                  )}

                  {m.relatedRoute && (
                    <Link
                      to={m.relatedRoute}
                      onClick={() => setOpen(false)}
                      className="mt-2 inline-block text-xs font-semibold text-[#B91C1C] dark:text-amber-300 underline underline-offset-2"
                    >
                      {m.relatedRouteLabel || 'Mở trang liên quan'} →
                    </Link>
                  )}
                </div>
              </div>
            ))}

            {/* Suggested quick questions */}
            <div className="pt-2">
              <p className="mb-1.5 text-[11px] font-medium text-stone-500 dark:text-stone-400">
                Câu hỏi gợi ý ({selectedTopic}):
              </p>
              <div className="space-y-1.5">
                {suggestedQuestions.map((faq) => (
                  <button
                    key={faq.id}
                    type="button"
                    onClick={() => answerQuery(faq.question)}
                    className="block w-full text-left rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2 text-xs text-stone-700 dark:text-stone-200 hover:border-[#124734] hover:bg-emerald-50/50 dark:hover:bg-stone-700 transition-colors"
                  >
                    {faq.question}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              answerQuery(input);
            }}
            className="flex items-center gap-2 border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi về 176/2026/TT-BCA, 84/2025/QH15, tố giác..."
              aria-label="Nhập câu hỏi cho Trợ lý Thanh tra số"
              className="flex-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 px-3 py-2 text-xs sm:text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#124734]"
            />
            <button
              type="submit"
              aria-label="Gửi câu hỏi"
              className="inline-flex items-center justify-center rounded-lg bg-[#124734] p-2.5 text-white hover:bg-[#0c3325] transition-colors"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
