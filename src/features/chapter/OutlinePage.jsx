export function OutlinePage() {
  return (
    <>
      <div className="editor-top" style={{ justifyContent: 'center' }}>
        <div className="titles" style={{ textAlign: 'center' }}>
          <div className="book">大纲</div>
          <div className="chapter-name">卷一 · 雪满弓刀</div>
        </div>
      </div>
      <div className="synopsis">
        <div className="h">总纲</div>
        <p>
          大雪封渡的年份，谢无咎回到离开三年的南津渡。渡口有人替他留着一盏灯，也有人替他留着一笔旧债。他要在雪化之前，见完所有欠他的人。
        </p>
      </div>
      <div className="vol">
        <div className="vol-head">
          <span className="vn">卷一</span>
          <span style={{ fontSize: 12, color: 'rgba(255,255,255,.7)' }}>雪满弓刀</span>
          <span className="cnt">3 章 · 6 千字</span>
        </div>
        <div className="ol-item">
          <span className="no">01</span>
          <span className="nm">雪夜渡口</span>
          <span className="beat">谢无咎归乡，猫与半块冷饼</span>
          <span className="st done">完稿</span>
        </div>
        <div className="ol-item">
          <span className="no">02</span>
          <span className="nm">灯下故人</span>
          <span className="beat">酒肆避雪，旧识认出残铁剑</span>
          <span className="st draft">草稿</span>
        </div>
        <div className="ol-item">
          <span className="no">03</span>
          <span className="nm">旧债</span>
          <span className="beat">灯的主人现身，债主浮出水面</span>
          <span className="st todo">未写</span>
        </div>
      </div>
      <div className="synopsis">
        <div className="h">卷二 · 灯与债（规划中）</div>
        <p>尚未展开。可在设定库中先建立「债主」与「灯」两张卡。</p>
      </div>
    </>
  );
}
