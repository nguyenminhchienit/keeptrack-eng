// Built-in practice content, so listening and speaking work right away (and without an AI key).
// AI-generated sets add more on demand.
import type { CefrLevel } from "@/features/vocabulary/ai";

export interface PracticeSentence {
  en: string;
  vi: string;
}

export const SENTENCE_BANK: Record<CefrLevel, PracticeSentence[]> = {
  A1: [
    { en: "My name is Anna and I am from Vietnam.", vi: "Tên tôi là Anna và tôi đến từ Việt Nam." },
    { en: "I have two brothers and one sister.", vi: "Tôi có hai anh trai và một chị gái." },
    { en: "We eat breakfast at seven o'clock.", vi: "Chúng tôi ăn sáng lúc bảy giờ." },
    { en: "The bus stop is near my house.", vi: "Trạm xe buýt ở gần nhà tôi." },
    { en: "She likes cats but she doesn't like dogs.", vi: "Cô ấy thích mèo nhưng không thích chó." },
    { en: "Can I have a cup of coffee, please?", vi: "Cho tôi một cốc cà phê được không?" },
    { en: "It is very hot today.", vi: "Hôm nay trời rất nóng." },
    { en: "My father works in a hospital.", vi: "Bố tôi làm việc ở một bệnh viện." },
  ],
  A2: [
    { en: "Last weekend I visited my grandparents in the countryside.", vi: "Cuối tuần trước tôi về thăm ông bà ở quê." },
    { en: "I usually take the bus because it is cheaper than a taxi.", vi: "Tôi thường đi xe buýt vì nó rẻ hơn taxi." },
    { en: "Could you tell me the way to the train station?", vi: "Bạn có thể chỉ tôi đường đến ga tàu không?" },
    { en: "We are going to watch a movie tonight.", vi: "Tối nay chúng tôi sẽ đi xem phim." },
    { en: "He was cooking dinner when the phone rang.", vi: "Anh ấy đang nấu bữa tối thì điện thoại reo." },
    { en: "I have never been to Japan, but I want to go.", vi: "Tôi chưa bao giờ đến Nhật Bản, nhưng tôi muốn đi." },
    { en: "You should drink more water when it is hot.", vi: "Bạn nên uống nhiều nước hơn khi trời nóng." },
    { en: "The shop opens at nine and closes at eight.", vi: "Cửa hàng mở cửa lúc chín giờ và đóng cửa lúc tám giờ." },
  ],
  B1: [
    { en: "If it rains tomorrow, we will stay at home and play board games.", vi: "Nếu mai trời mưa, chúng tôi sẽ ở nhà chơi cờ." },
    { en: "I have been learning English for three years, and I still enjoy it.", vi: "Tôi đã học tiếng Anh được ba năm và vẫn thấy thích." },
    { en: "The meeting was postponed because the manager was ill.", vi: "Cuộc họp bị hoãn vì quản lý bị ốm." },
    { en: "She asked me whether I had finished the report.", vi: "Cô ấy hỏi tôi đã làm xong báo cáo chưa." },
    { en: "Although the hotel was expensive, the service was disappointing.", vi: "Mặc dù khách sạn đắt, dịch vụ lại đáng thất vọng." },
    { en: "I'm looking forward to seeing you at the conference next month.", vi: "Tôi mong được gặp bạn ở hội nghị tháng sau." },
    { en: "You don't have to bring anything, but you can if you want.", vi: "Bạn không cần mang gì, nhưng muốn thì cứ mang." },
    { en: "The new park, which opened last year, is always crowded at weekends.", vi: "Công viên mới, mở cửa năm ngoái, lúc nào cuối tuần cũng đông." },
  ],
  B2: [
    { en: "Had I known about the traffic, I would have left much earlier.", vi: "Nếu biết trước kẹt xe, tôi đã đi sớm hơn nhiều." },
    { en: "The company is said to be planning a major expansion into Asia.", vi: "Người ta nói công ty đang lên kế hoạch mở rộng lớn sang châu Á." },
    { en: "Not only did she win the competition, but she also broke the record.", vi: "Cô ấy không chỉ thắng cuộc thi mà còn phá kỷ lục." },
    { en: "I'd rather you didn't mention this to anyone until it's official.", vi: "Tôi mong bạn đừng nói chuyện này với ai cho đến khi có thông báo chính thức." },
    { en: "Working from home has its advantages, but it can feel isolating.", vi: "Làm việc tại nhà có ưu điểm, nhưng có thể khiến ta thấy cô lập." },
    { en: "By the time we arrived, the concert had already started.", vi: "Khi chúng tôi đến nơi thì buổi hòa nhạc đã bắt đầu." },
    { en: "The more you practise speaking, the more confident you will become.", vi: "Bạn càng luyện nói nhiều, bạn sẽ càng tự tin." },
    { en: "He apologised for not replying to my email sooner.", vi: "Anh ấy xin lỗi vì đã không trả lời email của tôi sớm hơn." },
  ],
  C1: [
    { en: "Despite mounting pressure, the government has refused to reconsider its position.", vi: "Bất chấp áp lực ngày càng tăng, chính phủ vẫn từ chối xem xét lại lập trường." },
    { en: "It was only after the results came out that we realised how close the race had been.", vi: "Chỉ khi có kết quả, chúng tôi mới nhận ra cuộc đua sát sao đến mức nào." },
    { en: "The findings shed new light on how sleep affects long-term memory.", vi: "Các phát hiện mang lại góc nhìn mới về cách giấc ngủ ảnh hưởng đến trí nhớ dài hạn." },
    { en: "Were the proposal to be approved, it would transform public transport in the city.", vi: "Nếu đề xuất được thông qua, nó sẽ thay đổi giao thông công cộng của thành phố." },
    { en: "She has a remarkable ability to put people at ease in difficult situations.", vi: "Cô ấy có khả năng đặc biệt giúp mọi người thoải mái trong tình huống khó." },
    { en: "The project, while ambitious, was hampered by a lack of funding.", vi: "Dự án, dù đầy tham vọng, đã bị cản trở vì thiếu kinh phí." },
    { en: "Rarely have I seen such dedication from a team of volunteers.", vi: "Hiếm khi tôi thấy một đội tình nguyện tận tâm đến vậy." },
    { en: "Critics argue that the policy does little to address the root causes of poverty.", vi: "Giới phê bình cho rằng chính sách hầu như không giải quyết gốc rễ của nghèo đói." },
  ],
  C2: [
    { en: "The minister's remarks were widely interpreted as a thinly veiled criticism of the opposition.", vi: "Phát biểu của bộ trưởng được nhiều người hiểu là lời chỉ trích kín đáo nhắm vào phe đối lập." },
    { en: "Notwithstanding the setbacks, the expedition reached the summit ahead of schedule.", vi: "Bất chấp những trở ngại, đoàn thám hiểm đã lên tới đỉnh sớm hơn dự kiến." },
    { en: "Her argument, though elegantly made, rests on a number of questionable assumptions.", vi: "Lập luận của cô ấy, dù được trình bày khéo léo, dựa trên một số giả định đáng ngờ." },
    { en: "The novel's ambiguous ending has divided readers since its publication.", vi: "Cái kết mơ hồ của cuốn tiểu thuyết đã chia rẽ độc giả kể từ khi xuất bản." },
    { en: "Little did they suspect that the deal would unravel within a matter of weeks.", vi: "Họ không ngờ rằng thỏa thuận sẽ đổ vỡ chỉ trong vài tuần." },
    { en: "The reforms, far from curbing inequality, appear to have entrenched it further.", vi: "Các cải cách, thay vì kìm hãm bất bình đẳng, dường như còn làm nó ăn sâu hơn." },
    { en: "He was at pains to stress that the decision had not been taken lightly.", vi: "Ông ấy cố nhấn mạnh rằng quyết định không hề được đưa ra một cách tùy tiện." },
    { en: "Scientists remain divided over the extent to which the phenomenon can be reversed.", vi: "Các nhà khoa học vẫn chia rẽ về mức độ mà hiện tượng này có thể đảo ngược." },
  ],
};

export interface SpeakingTopic {
  question: string;
  vi: string;
}

export const SPEAKING_TOPICS: Record<CefrLevel, SpeakingTopic[]> = {
  A1: [
    { question: "Can you introduce yourself?", vi: "Hãy giới thiệu bản thân bạn." },
    { question: "What do you usually eat for breakfast?", vi: "Bạn thường ăn gì vào bữa sáng?" },
    { question: "Tell me about your family.", vi: "Kể về gia đình bạn." },
    { question: "What is your favourite colour and why?", vi: "Màu bạn thích nhất là gì và vì sao?" },
    { question: "What do you do on Sundays?", vi: "Bạn làm gì vào Chủ nhật?" },
    { question: "Describe your bedroom.", vi: "Mô tả phòng ngủ của bạn." },
  ],
  A2: [
    { question: "What did you do last weekend?", vi: "Cuối tuần trước bạn đã làm gì?" },
    { question: "Describe your best friend.", vi: "Mô tả người bạn thân nhất của bạn." },
    { question: "What are your plans for the next holiday?", vi: "Bạn có kế hoạch gì cho kỳ nghỉ tới?" },
    { question: "How do you get to school or work every day?", vi: "Hằng ngày bạn đi học hoặc đi làm bằng gì?" },
    { question: "Tell me about a place you visited and liked.", vi: "Kể về một nơi bạn đã đến và thích." },
    { question: "What is your favourite food? How do you make it?", vi: "Món ăn yêu thích của bạn là gì? Làm món đó thế nào?" },
  ],
  B1: [
    { question: "Why are you learning English, and how will it help you?", vi: "Vì sao bạn học tiếng Anh, và nó sẽ giúp bạn thế nào?" },
    { question: "Describe a difficult situation you solved.", vi: "Kể về một tình huống khó mà bạn đã giải quyết." },
    { question: "Do you prefer living in a city or in the countryside? Why?", vi: "Bạn thích sống ở thành phố hay nông thôn? Vì sao?" },
    { question: "What would you do if you won a lot of money?", vi: "Bạn sẽ làm gì nếu trúng một số tiền lớn?" },
    { question: "Tell me about a book or film that you recommend.", vi: "Giới thiệu một cuốn sách hoặc bộ phim bạn muốn gợi ý." },
    { question: "How has technology changed the way people communicate?", vi: "Công nghệ đã thay đổi cách mọi người giao tiếp như thế nào?" },
  ],
  B2: [
    { question: "Should students have to wear school uniforms? Give your opinion.", vi: "Học sinh có nên bắt buộc mặc đồng phục? Nêu ý kiến của bạn." },
    { question: "What are the pros and cons of working from home?", vi: "Ưu và nhược điểm của làm việc tại nhà là gì?" },
    { question: "Describe a goal you achieved and what you learned from it.", vi: "Kể về một mục tiêu bạn đã đạt được và bài học rút ra." },
    { question: "How can cities reduce traffic and pollution?", vi: "Các thành phố có thể giảm kẹt xe và ô nhiễm bằng cách nào?" },
    { question: "Is social media more helpful or harmful for young people?", vi: "Mạng xã hội có lợi hay có hại hơn cho người trẻ?" },
    { question: "If you could change one thing about your country's education system, what would it be?", vi: "Nếu được thay đổi một điều trong hệ thống giáo dục nước mình, bạn sẽ chọn điều gì?" },
  ],
  C1: [
    { question: "To what extent should governments regulate artificial intelligence?", vi: "Chính phủ nên quản lý trí tuệ nhân tạo đến mức nào?" },
    { question: "Is economic growth compatible with protecting the environment?", vi: "Tăng trưởng kinh tế có song hành được với bảo vệ môi trường không?" },
    { question: "How important is it to preserve traditional culture in a globalised world?", vi: "Giữ gìn văn hóa truyền thống trong thế giới toàn cầu hóa quan trọng đến mức nào?" },
    { question: "What makes a good leader? Use an example.", vi: "Điều gì làm nên một nhà lãnh đạo giỏi? Hãy lấy ví dụ." },
    { question: "Should university education be free for everyone?", vi: "Giáo dục đại học có nên miễn phí cho tất cả mọi người?" },
    { question: "How might work change over the next twenty years?", vi: "Công việc có thể thay đổi thế nào trong hai mươi năm tới?" },
  ],
  C2: [
    { question: "Can censorship ever be justified in a democratic society?", vi: "Kiểm duyệt có bao giờ chính đáng trong một xã hội dân chủ?" },
    { question: "Does history repeat itself, or do we learn from the past?", vi: "Lịch sử có lặp lại, hay chúng ta học được từ quá khứ?" },
    { question: "Is it ethical to use genetic engineering to enhance human abilities?", vi: "Dùng công nghệ gen để nâng cao năng lực con người có đạo đức không?" },
    { question: "How should societies balance individual freedom and collective safety?", vi: "Xã hội nên cân bằng tự do cá nhân và an toàn tập thể thế nào?" },
    { question: "What role should art play in political change?", vi: "Nghệ thuật nên đóng vai trò gì trong thay đổi chính trị?" },
    { question: "Is the pursuit of happiness a worthwhile goal in life?", vi: "Theo đuổi hạnh phúc có phải là mục tiêu đáng giá trong đời?" },
  ],
};
