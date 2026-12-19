"""In-process local model. stdin/stdout carry JSON Lines, never open a socket."""
from pathlib import Path
import sys, json, os
sys.stdout.reconfigure(encoding='utf8')
sys.stdin.reconfigure(encoding='utf8')
from llama_cpp import Llama, LlamaGrammar

def write(x):
    print(json.dumps(x,ensure_ascii=False,separators=(',',':')),flush=True)
model = Llama(model_path=str(Path(sys.argv[1]).resolve()),n_gpu_layers=0,n_ctx=3072,n_batch=256,
    n_threads=min(os.cpu_count() or 4,6),n_threads_batch=min(os.cpu_count() or 4,8),
    verbose=False,use_mmap=True,seed=1731)
write({'ready':True})
for line in sys.stdin:
    try:
        r=json.loads(line)
        clean=lambda v: v.replace('<|','').replace('|>','').replace('/think','')
        prompt='<|im_start|>system\n'+clean(r['system'])+'\n/no_think<|im_end|>\n<|im_start|>user\n'+clean(r['question'])+'<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n'
        schema=r.get('schema')
        g=LlamaGrammar.from_json_schema(json.dumps(schema,ensure_ascii=False),verbose=False) if schema else None
        out=model.create_completion(prompt=prompt,grammar=g,max_tokens=min(180,r.get('limit',120)),
            stop=['<|im_end|>','<|im_start|>','\n\n\n'],temperature=r.get('temperature',0.0),repeat_penalty=1.05)
        content=out['choices'][0]['text'].strip()
        write({'content':json.loads(content) if schema else content,'tokens':out['usage']['completion_tokens']})
    except Exception as ex:
        write({'error':type(ex).__name__})
