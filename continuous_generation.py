import os
import time
import requests
from volcenginesdkarkruntime import Ark

def download_video(video_url, index, output_dir="outputs"):
    """
    下载视频并保存到指定的文件夹，按序号命名以便于后续拼接
    """
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)
        
    # 构造文件路径，使用序号作为文件名，例如 001.mp4, 002.mp4
    file_path = os.path.join(output_dir, f"{index:03d}.mp4")
    print(f"正在下载视频到: {file_path}")
    
    try:
        response = requests.get(video_url, stream=True)
        response.raise_for_status()
        
        with open(file_path, 'wb') as f:
            for chunk in response.iter_content(chunk_size=8192):
                f.write(chunk)
        print(f"✅ 视频下载完成！")
        return file_path
    except Exception as e:
        print(f"❌ 视频下载失败: {e}")
        return None

def generate_video_with_last_frame(prompt, initial_image_url=None, index=1):
    """
    生成视频并返回视频 URL 和最后一帧 URL，同时将视频下载到本地
    """
    api_key = os.getenv("ARK_API_KEY")
    client = Ark(
        base_url="https://ark.cn-beijing.volces.com/api/v3",
        api_key=api_key
    )
    
    model_id = os.getenv("ARK_MODEL_ID")
    
    print(f"----- 开始生成视频 {index}: {prompt} -----")
    
    content = [{
        "text": prompt,
        "type": "text"
    }]
    
    if initial_image_url:
        content.append({
            "image_url": {
                "url": initial_image_url
            },
            "type": "image_url"
        })
    
    create_result = client.content_generation.tasks.create(
        model=model_id,
        content=content,
        return_last_frame=True,
        ratio="adaptive",
        duration=5,
        watermark=False,
    )
    
    task_id = create_result.id
    print(f"任务已提交，任务 ID: {task_id}")
    
    while True:
        get_result = client.content_generation.tasks.get(task_id=task_id)
        status = get_result.status
        
        if status == "succeeded":
            print(f"✅ 视频 {index} 生成成功！")
            try:
                video_url = get_result.content.video_url
                last_frame_url = get_result.content.last_frame_url
                
                # 自动下载到 outputs 文件夹
                download_video(video_url, index)
                
                return video_url, last_frame_url
            except Exception as e:
                print(f"❌ 获取视频 URL 或最后一帧失败: {e}")
                return None, None
        elif status in ["failed", "cancelled"]:
            print(f"❌ 视频 {index} 生成失败！")
            error_msg = get_result.error.message if get_result.error else "Unknown error"
            print(f"错误信息: {error_msg}")
            return None, None
        else:
            print(f"当前状态: {status}, 10秒后重试...")
            time.sleep(10)

if __name__ == "__main__":
    # 定义 3 个分镜提示词
    prompts = [
        "女孩抱着狐狸，女孩睁开眼，温柔地看向镜头，狐狸友善地抱着，镜头缓缓拉出，女孩的头发被风吹动",
        "女孩和狐狸在草地上奔跑，阳光明媚，女孩的笑容灿烂，狐狸欢快地跳跃",
        "女孩和狐狸坐在树下休息，女孩轻轻抚摸狐狸的毛发，狐狸温顺地趴在女孩腿上"
    ]
    
    # 初始首帧图片
    initial_image_url = "https://ark-project.tos-cn-beijing.volces.com/doc_image/i2v_foxrgirl.png"
    
    # 连续生成视频
    for i, prompt in enumerate(prompts):
        video_url, last_frame_url = generate_video_with_last_frame(prompt, initial_image_url, index=i+1)
        
        if video_url and last_frame_url:
            print(f"视频 {i+1} 已完成，最后一帧将作为下一段视频的首帧")
            initial_image_url = last_frame_url
        else:
            print(f"❌ 视频 {i+1} 生成失败，停止后续生成。")
            break
            
    print("\n🎉 所有分镜生成并下载完毕！您可以运行 concat_videos.py 来拼接它们。")