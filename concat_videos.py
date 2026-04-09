import os
import subprocess
import argparse

def concat_videos(input_dir="outputs", output_file="final_video.mp4"):
    """
    使用 ffmpeg 拼接指定文件夹下的所有 MP4 视频
    """
    if not os.path.exists(input_dir):
        print(f"❌ 找不到输入文件夹: {input_dir}")
        return False
        
    # 获取文件夹中所有的 mp4 文件，并按照文件名排序
    video_files = sorted([f for f in os.listdir(input_dir) if f.endswith('.mp4')])
    
    if not video_files:
        print(f"❌ 文件夹 {input_dir} 中没有找到 mp4 视频文件。")
        return False
        
    print(f"找到 {len(video_files)} 个视频文件待拼接:")
    for v in video_files:
        print(f" - {v}")
        
    # 创建供 ffmpeg 读取的 concat.txt 文件列表
    concat_list_path = os.path.join(input_dir, "concat_list.txt")
    with open(concat_list_path, 'w') as f:
        for video in video_files:
            # ffmpeg concat 要求路径格式为: file 'filename.mp4'
            f.write(f"file '{video}'\n")
            
    print(f"\n✅ 已生成合并列表: {concat_list_path}")
    print(f"🚀 开始调用 ffmpeg 拼接视频...")
    
    # 构建 ffmpeg 拼接命令
    # ffmpeg -f concat -safe 0 -i concat_list.txt -c copy final_video.mp4
    output_path = os.path.join(input_dir, output_file)
    
    command = [
        "ffmpeg",
        "-y", # 覆盖已存在的文件
        "-f", "concat",
        "-safe", "0",
        "-i", concat_list_path,
        "-c", "copy",
        output_path
    ]
    
    try:
        # 执行命令，将标准输出和标准错误隐藏（或者您可以去掉 stdout, stderr 以查看日志）
        result = subprocess.run(command, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        print(f"\n🎉 视频拼接成功！")
        print(f"最终视频保存在: {output_path}")
        
        # 清理临时的 concat_list.txt 文件
        os.remove(concat_list_path)
        return True
    except subprocess.CalledProcessError as e:
        print(f"\n❌ ffmpeg 拼接失败。错误信息:")
        print(e.stderr)
        return False
    except FileNotFoundError:
        print("\n❌ 找不到 ffmpeg 命令。请确保您的系统已安装 ffmpeg 并配置了环境变量。")
        print("macOS 可以通过命令安装: brew install ffmpeg")
        return False

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="拼接指定文件夹中的短视频")
    parser.add_argument("-d", "--dir", default="outputs", help="包含分段视频的目录路径 (默认: outputs)")
    parser.add_argument("-o", "--output", default="final_video.mp4", help="合并后输出的视频文件名 (默认: final_video.mp4)")
    
    args = parser.parse_args()
    
    concat_videos(input_dir=args.dir, output_file=args.output)