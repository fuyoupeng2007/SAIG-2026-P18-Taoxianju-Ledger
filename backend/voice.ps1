param([switch]$Verify)
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new()
Add-Type -AssemblyName System.Speech
$culture=[cultureinfo]'zh-CN'
if($Verify){
  $speaker=[System.Speech.Synthesis.SpeechSynthesizer]::new()
  $speaker.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Female,[System.Speech.Synthesis.VoiceAge]::Adult,0,$culture)
  $speaker.Rate=-2
  $sentences=@('卖了三碗热干面','卖了五碗炸酱面','卖了六杯豆浆','卖了八个卤蛋','卖了十二碗牛肉汤面','卖了十碗青菜汤面','进了五斤青菜十元','买了十斤面条五十元','买了三斤牛肉九十元','进了八斤黄豆四十元','卖了七碗青菜汤面','卖了十七碗青菜汤面','卖了七碗热干面','卖了十碗热干面')
  foreach($s in $sentences){
    $stream=[IO.MemoryStream]::new()
    $speaker.SetOutputToWaveStream($stream)
    $speaker.Speak($s)
    $speaker.SetOutputToNull()
    Write-Output ($s+'|'+[Convert]::ToBase64String($stream.ToArray()))
    $stream.Dispose()
  }
  $speaker.Dispose()
  exit
}
$engine=[System.Speech.Recognition.SpeechRecognitionEngine]::new($culture)
$engine.MaxAlternates=3
$engine.InitialSilenceTimeout=[TimeSpan]::FromSeconds(8)
$engine.EndSilenceTimeout=[TimeSpan]::FromMilliseconds(1200)
$engine.EndSilenceTimeoutAmbiguous=[TimeSpan]::FromMilliseconds(1800)
function Add-ChineseRule([string]$items){
  $rule=[System.Speech.Recognition.GrammarBuilder]::new()
  $rule.Culture=$culture
  foreach($s in $items.Split(' ')){
    $rule.Append([System.Speech.Recognition.Choices]::new([string[]]$s.Split('|')))
  }
  $engine.LoadGrammar([System.Speech.Recognition.Grammar]::new($rule))
}
$digits='一二三四五六七八九'
$nums=@('两','一百')
foreach($i in 1..99){
 $t=[math]::Floor($i/10)
 $s=''
 if($t -gt 1){$s+=$digits[$t-1]}
 if($t){$s+='十'}
 if($i%10){$s+=$digits[($i%10)-1]}
 $nums+=$s
}
$nums=$nums -join '|'
$sales="卖了|售出|卖出|今天卖了|卖 $nums"
Add-ChineseRule "$sales 碗|份 鱼籽炸酱面|炸酱面|招牌热干面|热干面|牛肉拌面|素拌面|清汤鸡蛋面|鲜肉小馄饨|青菜汤面|牛肉汤面"
Add-ChineseRule "$sales 个|份 卤蛋|炸面窝|面窝"
Add-ChineseRule "$sales 杯|碗|份 豆浆|鲜豆浆|米酒糊|酸梅汤"
Add-ChineseRule "进了|买了|采购|购入|今天买了 $nums 斤|公斤|个|袋|包 面条|鸡蛋|牛肉|青菜|面粉|鱼籽|黄豆|猪肉|葱花|芝麻酱 $nums 元|块|块钱"
while($null -ne ($line=[Console]::In.ReadLine())){
  $stream=[IO.MemoryStream]::new([Convert]::FromBase64String($line))
  $engine.SetInputToWaveStream($stream)
  $result=$engine.Recognize()
  if($result -and $result.Confidence -ge 0.24){
    Write-Output ($result.Text+'|'+$result.Confidence.ToString([cultureinfo]::InvariantCulture))
  }else{Write-Output '-'}
  $engine.SetInputToNull()
  $stream.Dispose()
}
$engine.Dispose()