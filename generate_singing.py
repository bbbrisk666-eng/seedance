import os
import base64
from volcenginesdkarkruntime import Ark
import time
import requests

def encode_image_to_base64(image_path):
    """将本地图片转换为 Base64 Data URI"""
    with open(image_path, "rb") as image_file:
        encoded_string = base64.b64encode(image_file.read()).decode('utf-8')
        mime_type = "image/jpeg"
        if image_path.lower().endswith(".png"):
            mime_type = "image/png"
        return f"data:{mime_type};base64,{encoded_string}"

def download_video(video_url, task_id, output_dir="outputs"):
    """下载视频到本地"""
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)
    file_path = os.path.join(output_dir, f"{task_id}.mp4")
    print(f"正在下载视频到: {file_path}")
    response = requests.get(video_url, stream=True)
    response.raise_for_status()
    with open(file_path, 'wb') as f:
        for chunk in response.iter_content(chunk_size=8192):
            f.write(chunk)
    print(f"✅ 视频下载完成: {file_path}")
    return file_path

# 图片路径
image_path = "/Users/brisk/Downloads/微信图片_2026-04-08_153502_214.jpg"

# 提示词 - 唱小乌龟
prompt = "这个人正在深情演唱小乌龟这首歌，嘴巴随着歌词节奏张开闭合，表情投入，微微点头，像是在卡拉OK唱歌，背景是温馨的室内环境"

# 获取 API Key
api_key = os.getenv("ARK_API_KEY")

# 初始化客户端
client = Ark(
    base_url="https://ark.cn-beijing.volces.com/api/v3",
    api_key=api_key
)

model_id = os.getenv("ARK_MODEL_ID")

# 转换图片
print(f"正在处理图片: {image_path}")
base64_image = encode_image_to_base64(image_path)

# 构建 content
content = [
    {"type": "text", "text": prompt},
    {"type": "image_url", "image_url": {"url": base64_image}}
]

print("----- 提交视频生成任务 -----")
print(f"提示词: {prompt}")

# 尝试 10 秒，如果失败则改用 5 秒
create_result = client.content_generation.tasks.create(
    model=model_id,
    content=content,
    ratio="adaptive",
    duration=10,
    watermark=False,
)

task_id = create_result.id
print(f"任务已提交，任务 ID: {task_id}")

# 轮询状态
while True:
    get_result = client.content_generation.tasks.get(task_id=task_id)
    status = get_result.status

    if status == "succeeded":
        print("✅ 视频生成成功！")
        video_url = get_result.content.video_url
        print(f"视频链接: {video_url}")
        download_video(video_url, task_id)
        break
    elif status in ["failed", "cancelled"]:
        print("❌ 任务失败")
        error_msg = get_result.error.message if get_result.error else "Unknown error"
        print(f"错误信息: {error_msg}")
        break
    else:
        print(f"当前状态: {status}, 10秒后重试...")
        time.sleep(10)