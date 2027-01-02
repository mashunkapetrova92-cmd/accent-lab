from playwright.sync_api import Page
_g=Page.goto
def goto(self,u,**k):
    try: return _g(self,u,**k)
    except Exception as e:
        if 'interrupt' not in str(e): raise
        self.wait_for_timeout(400)
Page.goto=goto
