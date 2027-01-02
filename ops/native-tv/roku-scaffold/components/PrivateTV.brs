sub init()
  m.play = m.top.findNode("play")
  m.program = m.top.findNode("program")
  m.status = m.top.findNode("status")
  m.video = m.top.findNode("video")
  m.active = false
  m.item = invalid
  raw = ReadAsciiFile("pkg:/catalog.json")
  if raw = invalid or raw = ""
    unavailable()
    return
  end if
  catalog = ParseJson(raw)
  if catalog = invalid
    unavailable()
    return
  end if
  if type(catalog) <> "roAssociativeArray"
    unavailable()
    return
  end if
  if catalog.schema <> 1 or catalog.scope <> "private-device-test-only" or catalog.titles = invalid
    unavailable()
    return
  end if
  if type(catalog.titles) <> "roArray"
    unavailable()
    return
  end if
  if catalog.titles.Count() <> 1
    unavailable()
    return
  end if
  item = catalog.titles[0]
  if type(item) <> "roAssociativeArray"
    unavailable()
    return
  end if
  if not approved(item)
    unavailable()
    return
  end if
  m.item = item
  m.program.text = item.title
  m.status.text = "Press OK to request this reviewed test stream. Nothing plays automatically."
  m.play.visible = true
  m.play.ObserveField("buttonSelected", "beginPlayback")
  m.video.ObserveField("state", "onVideoState")
  m.play.SetFocus(true)
end sub

function approved(item as Object) as Boolean
  if item.id = invalid or item.title = invalid or item.url = invalid or item.subtitleUrl = invalid or item.duration = invalid or item.validUntilEpochSeconds = invalid
    return false
  end if
  if type(item.id) <> "roString" and type(item.id) <> "String"
    return false
  end if
  if type(item.duration) <> "roInt" and type(item.duration) <> "Integer" and type(item.duration) <> "Float" and type(item.duration) <> "Double" and type(item.duration) <> "roFloat" and type(item.duration) <> "roDouble" and type(item.duration) <> "roInteger" and type(item.duration) <> "LongInteger"
    return false
  end if
  if item.scope <> "private-device-test-only" or item.streamFormat <> "hls"
    return false
  end if
  idCheck = CreateObject("roRegex", "^[a-z0-9][a-z0-9-]{1,63}$", "")
  if not idCheck.IsMatch(item.id) or item.duration < 600 or item.duration > 14400
    return false
  end if
  dateNow = CreateObject("roDateTime")
  if dateNow.AsSeconds() + item.duration >= item.validUntilEpochSeconds
    return false
  end if
  base = "https://lityfied.com/universe/hls/native-private/" + item.id + "/"
  return item.url = base + "master.m3u8" and item.subtitleUrl = base + "captions-en.srt"
end function

sub unavailable()
  m.program.text = "No approved private title"
  m.status.text = "Use an explicitly reviewed, verified private preparation package. Back exits."
  m.play.visible = false
  m.top.SetFocus(true)
end sub

sub beginPlayback()
  if m.item = invalid or m.active then return
  if not approved(m.item)
    unavailable()
    return
  end if
  c = CreateObject("roSGNode", "ContentNode")
  c.title = m.item.title
  c.url = m.item.url
  c.streamFormat = "hls"
  c.subtitleUrl = m.item.subtitleUrl
  m.active = true
  m.video.content = c
  m.video.visible = true
  m.video.SetFocus(true)
  m.video.control = "play"
end sub

sub endPlayback(message as String)
  if not m.active then return
  m.active = false
  m.video.control = "stop"
  m.video.visible = false
  m.status.text = message
  m.play.SetFocus(true)
end sub

sub onVideoState()
  if not m.active then return
  state = m.video.state
  if state = "error"
    endPlayback("Stream unavailable on this device. Review delivery and device QA; no fallback to a different title.")
  else if state = "finished"
    endPlayback("Playback complete.")
  end if
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
  if press and key = "back" and m.active
    endPlayback("Playback stopped.")
    return true
  end if
  return false
end function
