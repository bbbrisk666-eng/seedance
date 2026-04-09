import os
import time
import requests
import base64
from volcenginesdkarkruntime import Ark

def encode_image_to_base64(image_path):
    """
    将本地图片文件转换为 Base64 格式的 Data URI
    """
    with open(image_path, "rb") as image_file:
        encoded_string = base64.b64encode(image_file.read()).decode('utf-8')
        # 根据扩展名判断 mimetype，这里简单处理，实际可更严谨
        mime_type = "image/jpeg"
        if image_path.lower().endswith(".png"):
            mime_type = "image/png"
        return f"data:{mime_type};base64,{encoded_string}"

def download_video(video_url, task_id, output_dir="outputs"):
    """
    下载视频并保存到指定的文件夹
    """
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)
        
    # 构造文件路径，使用 task_id 作为文件名
    file_path = os.path.join(output_dir, f"{task_id}.mp4")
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

def create_text_to_video_content(prompt):
    """
    生成 文生视频 的 content 配置
    """
    return [
        {
            "type": "text",
            "text": prompt
        }
    ]

def create_image_to_video_first_frame_content(prompt, first_frame_url):
    """
    生成 图生视频(基于首帧) 的 content 配置
    """
    return [
        {
            "type": "text",
            "text": prompt
        },
        {
            "type": "image_url",
            "image_url": {
                "url": first_frame_url
            }
        }
    ]

def create_image_to_video_first_last_frame_content(prompt, first_frame_url, last_frame_url):
    """
    生成 图生视频(基于首尾帧) 的 content 配置
    """
    return [
        {
            "type": "text",
            "text": prompt
        },
        {
            "type": "image_url",
            "image_url": {
                "url": first_frame_url
            },
            "role": "first_frame"
        },
        {
            "type": "image_url",
            "image_url": {
                "url": last_frame_url
            },
            "role": "last_frame"
        }
    ]

def create_image_to_video_reference_content(prompt, reference_image_urls):
    """
    生成 图生视频(基于参考图) 的 content 配置
    支持输入 1-4 张参考图
    """
    content = [
        {
            "type": "text",
            "text": prompt
        }
    ]

    # 限制最多4张参考图
    for url in reference_image_urls[:4]:
        content.append({
            "type": "image_url",
            "image_url": {
                "url": url
            },
            "role": "reference_image"
        })

    return content

def create_all_reference_content(prompt, reference_image_urls=None, reference_video_urls=None, reference_audio_urls=None):
    """
    生成 全能参考模式 的 content 配置
    支持同时使用图片、视频、音频作为参考素材

    :param prompt: 提示词，可在其中用 [图1]、[视频1]、[音频1] 等引用素材
    :param reference_image_urls: 参考图片 URL 列表（最多 4 张）
    :param reference_video_urls: 参考视频 URL 列表
    :param reference_audio_urls: 参考音频 URL 列表
    """
    content = [
        {
            "type": "text",
            "text": prompt
        }
    ]

    # 添加参考图片（最多4张）
    if reference_image_urls:
        for i, url in enumerate(reference_image_urls[:4]):
            content.append({
                "type": "image_url",
                "image_url": {
                    "url": url
                },
                "role": "reference_image"
            })

    # 添加参考视频
    if reference_video_urls:
        for i, url in enumerate(reference_video_urls):
            content.append({
                "type": "video_url",
                "video_url": {
                    "url": url
                },
                "role": "reference_video"
            })

    # 添加参考音频
    if reference_audio_urls:
        for i, url in enumerate(reference_audio_urls):
            content.append({
                "type": "audio_url",
                "audio_url": {
                    "url": url
                },
                "role": "reference_audio"
            })

    return content

def generate_video(
    mode="text2video",
    prompt="",
    image_urls=None,
    video_urls=None,
    audio_urls=None,
    generate_audio=False,
    ratio="16:9",
    resolution="720p",
    duration=15,
    frames=None,
    seed=11,
    camera_fixed=False,
    watermark=False
):
    """
    统一视频生成函数
    :param mode: 模式 ("text2video", "image2video_first", "image2video_first_last", "image2video_ref", "all_ref")
    :param prompt: 提示词
    :param image_urls: 包含相关图片 URL 的列表或字典
    :param video_urls: 参考视频 URL 列表（仅 all_ref 模式）
    :param audio_urls: 参考音频 URL 列表（仅 all_ref 模式）
    :param generate_audio: 是否生成有声视频 (对文生视频和首帧/首尾帧生效)
    :param ratio: 视频宽高比，如图生视频可传入 "adaptive" 自动适应图片，默认 "16:9"
    :param resolution: 视频分辨率，默认 "720p"
    :param duration: 视频时长（秒），默认 15，Either duration or frames is required
    :param frames: 视频总帧数，如果指定则覆盖 duration 逻辑
    :param seed: 随机种子，默认 11
    :param camera_fixed: 是否固定镜头，默认 False
    :param watermark: 是否带水印，默认 False
    """
    # 从环境变量中获取 API Key，如果没有配置则使用提供的默认 Key
    api_key = os.getenv("ARK_API_KEY")
    
    # 初始化 Ark 客户端
    client = Ark(
        base_url="https://ark.cn-beijing.volces.com/api/v3",
        api_key=api_key
    )
    
    # 替换成您的 Seedance 2.0 接入点模型 ID
    model_id = os.getenv("ARK_MODEL_ID")
    
    # 根据不同模式构建 content 和额外参数
    content = []
    
    if mode == "text2video":
        if not prompt:
            prompt = "写实风格，晴朗的蓝天之下，一大片白色的雏菊花田，镜头逐渐拉近，最终定格在一朵雏菊花的特写上，花瓣上有几颗晶莹的露珠"
        content = create_text_to_video_content(prompt)
        
    elif mode == "image2video_first":
        if not image_urls or len(image_urls) < 1:
            print("❌ 缺少首帧图片 URL")
            return
        content = create_image_to_video_first_frame_content(prompt, image_urls[0])
        
    elif mode == "image2video_first_last":
        if not image_urls or len(image_urls) < 2:
            print("❌ 缺少首尾帧图片 URL")
            return
        content = create_image_to_video_first_last_frame_content(prompt, image_urls[0], image_urls[1])
        
    elif mode == "image2video_ref":
        if not image_urls or len(image_urls) < 1:
            print("❌ 缺少参考图 URL")
            return
        content = create_image_to_video_reference_content(prompt, image_urls)

    elif mode == "all_ref":
        # 全能参考模式：支持图片、视频、音频作为参考素材
        content = create_all_reference_content(
            prompt,
            reference_image_urls=image_urls,
            reference_video_urls=video_urls,
            reference_audio_urls=audio_urls
        )

    else:
        print(f"❌ 不支持的生成模式: {mode}")
        return

    print(f"----- 开始创建视频生成任务 (模式: {mode}) -----")
    
    # 构建公共请求参数
    request_kwargs = {
        "model": model_id,
        "content": content,
        "ratio": ratio,
        "resolution": resolution,
        "seed": seed,
        "camera_fixed": camera_fixed,
        "watermark": watermark,
        "generate_audio": generate_audio
    }
    
    # 时长和帧数二选一
    if frames is not None:
        request_kwargs["frames"] = frames
    else:
        request_kwargs["duration"] = duration

    # 提交生成任务
    create_result = client.content_generation.tasks.create(**request_kwargs)
    
    task_id = create_result.id
    print(f"任务已提交，任务 ID: {task_id}")
    
    # 轮询获取任务状态
    print("----- 开始轮询任务状态 -----")
    while True:
        get_result = client.content_generation.tasks.get(task_id=task_id)
        status = get_result.status
        
        if status == "succeeded":
            print("\n----- 任务生成成功 -----")
            video_url = get_result.content.video_url
            print(f"视频链接: {video_url}")
            
            # 下载视频到 outputs 文件夹
            download_video(video_url, task_id)
            break
            
        elif status in ["failed", "cancelled"]:
            print("\n----- 任务生成失败或被取消 -----")
            error_msg = get_result.error.message if get_result.error else "Unknown error"
            print(f"错误信息: {error_msg}")
            break
            
        else:
            print(f"当前状态: {status}, 10秒后重试...")
            time.sleep(10)

if __name__ == "__main__":
    # 您可以在这里修改 mode 测试不同功能
    # mode 支持: "text2video", "image2video_first", "image2video_first_last", "image2video_ref", "all_ref"

    # 示例 1: 文生视频 (随机性高，激发灵感)
    # generate_video(
    #     mode="text2video",
    #     prompt="写实风格，晴朗的蓝天之下，一大片白色的雏菊花田，镜头逐渐拉近，最终定格在一朵雏菊花的特写上，花瓣上有几颗晶莹的露珠",
    #     duration=15,
    #     watermark=False
    # )

    # 示例 2: 图生视频-基于首帧 - 唱小乌龟
    # local_image_path = "/Users/brisk/Downloads/微信图片_2026-04-08_153502_214.jpg"
    # if os.path.exists(local_image_path):
    #     base64_image = encode_image_to_base64(local_image_path)
    #     generate_video(
    #         mode="image2video_first",
    #         prompt="这个人正在深情演唱小乌龟这首歌，嘴巴随着歌词节奏张开闭合，表情投入，微微点头，像是在卡拉OK唱歌，开口唱歌",
    #         image_urls=[base64_image],
    #         generate_audio=True,
    #         ratio="adaptive",
    #         duration=5,
    #         watermark=False
    #     )
    # else:
    #     print(f"图片不存在: {local_image_path}")

    # 示例 3: 图生视频-基于首尾帧 (含音频)
    # generate_video(
    #     mode="image2video_first_last",
    #     prompt="图中女孩对着镜头说\"茄子\"，360度环绕运镜",
    #     image_urls=[
    #         "https://ark-project.tos-cn-beijing.volces.com/doc_image/seepro_first_frame.jpeg",
    #         "https://ark-project.tos-cn-beijing.volces.com/doc_image/seepro_last_frame.jpeg"
    #     ],
    #     generate_audio=True,
    #     ratio="adaptive",
    #     duration=15,
    #     watermark=False
    # )

    # 示例 4: 图生视频-基于参考图 (高度还原特征，最多4张)
    # generate_video(
    #     mode="image2video_ref",
    #     prompt="[图1]戴着眼镜穿着蓝色T恤的男生和[图2]的柯基小狗，坐在[图3]的草坪上，视频卡通风格",
    #     image_urls=[
    #         "https://ark-project.tos-cn-beijing.volces.com/doc_image/seelite_ref_1.png",
    #         "https://ark-project.tos-cn-beijing.volces.com/doc_image/seelite_ref_2.png",
    #         "https://ark-project.tos-cn-beijing.volces.com/doc_image/seelite_ref_3.png"
    #     ],
    #     duration=15,
    #     watermark=False
    # )

    # 示例 5: 全能参考模式 (支持图片、视频、音频多素材融合)
    generate_video(
        mode="all_ref",
        prompt="全程使用视频1的第一视角构图，全程使用音频1作为背景音乐。第一人称视角果茶宣传广告，seedance牌「苹苹安安」苹果果茶限定款；首帧为图片1，你的手摘下一颗带晨露的阿克苏红苹果，轻脆的苹果碰撞声；2-4 秒：快速切镜，你的手将苹果块投入雪克杯，加入冰块与茶底，用力摇晃，冰块碰撞声与摇晃声卡点轻快鼓点，背景音：「鲜切现摇」；4-6 秒：第一人称成品特写，分层果茶倒入透明杯，你的手轻挤奶盖在顶部铺展，在杯身贴上粉红包标，镜头拉近看奶盖与果茶的分层纹理；6-8 秒：第一人称手持举杯，你将图片2中的果茶举到镜头前（模拟递到观众面前的视角），杯身标签清晰可见，背景音「来一口鲜爽」，尾帧定格为图片2。背景声音统一为女生音色。",
        image_urls=[
            "https://ark-project.tos-cn-beijing.volces.com/doc_image/r2v_tea_pic1.jpg",
            "https://ark-project.tos-cn-beijing.volces.com/doc_image/r2v_tea_pic2.jpg"
        ],
        video_urls=[
            "https://ark-project.tos-cn-beijing.volces.com/doc_video/r2v_tea_video1.mp4"
        ],
        audio_urls=[
            "https://ark-project.tos-cn-beijing.volces.com/doc_audio/r2v_tea_audio1.mp3"
        ],
        generate_audio=True,
        ratio="16:9",
        duration=11,
        watermark=False
    )
